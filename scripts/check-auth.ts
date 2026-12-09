// npm run check:auth (Task 19b). Sign-in, sessions and role safety against the running app.
// Needs the app running in demo mode (DEMO_MODE=true) with the demo seed, and DEMO_USER_PASSWORD in .env.local.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { db } from "../lib/db";

const base = process.env.CHECK_BASE_URL ?? "http://localhost:3000";
const password = process.env.DEMO_USER_PASSWORD ?? "";
let failed = 0;
function expect(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok || detail === undefined ? "" : ` (${JSON.stringify(detail)})`}`);
  if (!ok) failed++;
}

const json = { "Content-Type": "application/json", origin: base };
const cookieOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const signIn = (email: string, pw: string, ip = "203.0.113.10", extra: Record<string, unknown> = {}) =>
  fetch(`${base}/api/auth/sign-in/email`, { method: "POST", headers: { ...json, "x-forwarded-for": ip }, body: JSON.stringify({ email, password: pw, ...extra }) });
const me = (cookie?: string) => fetch(`${base}/api/me`, { headers: cookie ? { cookie } : {} });

async function main() {
  const up = await fetch(`${base}/api/health`).then((r) => r.ok).catch(() => false);
  if (!up) throw new Error(`The app isn't running at ${base}.`);
  if (password.length < 12) throw new Error("DEMO_USER_PASSWORD is not set in .env.local.");
  const viewer = await db.user.findFirstOrThrow({ where: { role: "VIEWER" } });
  const ops = await db.user.findFirstOrThrow({ where: { role: "OPERATIONS_MANAGER" } });
  await db.rateLimit.deleteMany();

  // 1. Signed out
  expect("Signed out: /api/me is 401", (await me()).status === 401);
  // Next.js may answer a page redirect as 307 or as a 200 that redirects in the browser; either way no data may be in it.
  const page = await fetch(`${base}/status`, { redirect: "manual" });
  const html = page.status === 200 ? await page.text() : "";
  const anyMilestone = await db.milestone.findFirstOrThrow({ select: { title: true } });
  expect("Signed out: a page redirects away and shows no data", (page.status >= 300 && page.status < 400) || (html.includes("NEXT_REDIRECT") && !html.includes(anyMilestone.title)), page.status);

  // 2. No public sign-up
  const signUp = await fetch(`${base}/api/auth/sign-up/email`, { method: "POST", headers: json, body: JSON.stringify({ email: "intruder@example.com", password: "a-long-password-123", name: "Intruder" }) });
  expect("Public sign-up is refused", !signUp.ok, signUp.status);
  expect("No account was created by the sign-up attempt", (await db.user.count({ where: { email: "intruder@example.com" } })) === 0);

  // 3. Wrong password and unknown email get the same answer
  const wrong = await signIn(viewer.email, "not-the-password-123", "203.0.113.20");
  const unknown = await signIn("nobody@demo.example.com", "not-the-password-123", "203.0.113.21");
  expect("Wrong password is refused (401)", wrong.status === 401, wrong.status);
  expect("Unknown email gets the same status as a wrong password", unknown.status === wrong.status, [unknown.status, wrong.status]);

  // 4. Right password: a session cookie that scripts can't read
  const ok = await signIn(viewer.email, password, "203.0.113.30", { role: "PARTNERSHIPS" });
  expect("Correct password signs in (200)", ok.status === 200, ok.status);
  const raw = ok.headers.getSetCookie().find((c) => c.includes("session_token")) ?? "";
  expect("Session cookie is HttpOnly", /httponly/i.test(raw), raw);
  expect("Session cookie is SameSite=Lax", /samesite=lax/i.test(raw), raw);
  const cookie = cookieOf(ok);
  const who = await me(cookie).then((r) => r.json());
  expect("Session gives the right person", who.user?.id === viewer.id, who);
  expect("Role sent at sign-in is ignored (still VIEWER)", who.user?.role === "VIEWER", who.user?.role);

  // 5. Role can't be changed through the profile endpoint
  const upd = await fetch(`${base}/api/auth/update-user`, { method: "POST", headers: { ...json, cookie }, body: JSON.stringify({ role: "PARTNERSHIPS" }) });
  const after = await db.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { role: true } });
  expect("Profile update can't change the role", after.role === "VIEWER", { status: upd.status, role: after.role });

  // 6. Role checks still apply with a real session
  const write = await fetch(`${base}/api/projects/${"x".repeat(10)}`, { method: "DELETE", headers: { ...json, cookie } });
  expect("Viewer session can't delete a project (403)", write.status === 403, write.status);

  // 7. A tampered cookie is rejected
  const tampered = cookie.replace(/session_token=([^;]{4})/, "session_token=XXXX");
  expect("Tampered session cookie is rejected (401)", (await me(tampered)).status === 401);

  // 8. Sign-out ends the session on the server, not just in the browser
  const before = await db.session.count({ where: { userId: viewer.id } });
  const out = await fetch(`${base}/api/auth/sign-out`, { method: "POST", headers: { ...json, cookie }, body: "{}" });
  expect("Sign-out succeeds", out.ok, out.status);
  expect("Sign-out deletes the session row", (await db.session.count({ where: { userId: viewer.id } })) === before - 1);
  expect("The old cookie no longer works (401)", (await me(cookie)).status === 401);

  // 9. Password guessing is slowed: 10 attempts a minute per address, then 429
  const statuses: number[] = [];
  for (let i = 0; i < 12; i++) statuses.push((await signIn(ops.email, `guess-number-${i}-xyz`, "203.0.113.99")).status);
  expect("11th and later attempts in a minute get 429", statuses.slice(10).every((s) => s === 429), statuses);
  const elsewhere = await signIn(ops.email, password, "203.0.113.100");
  expect("Other addresses are not blocked", elsewhere.status === 200, elsewhere.status);
  await fetch(`${base}/api/auth/sign-out`, { method: "POST", headers: { ...json, cookie: cookieOf(elsewhere) }, body: "{}" });

  // 10. Passwords are stored only as hashes
  const acct = await db.account.findFirstOrThrow({ where: { userId: viewer.id, providerId: "credential" } });
  expect("Stored password is a hash, not the password", !!acct.password && acct.password !== password && acct.password.length > 40);

  await db.rateLimit.deleteMany();
  console.log(failed ? `\n${failed} auth check(s) FAILED` : "\nAll auth checks passed");
  if (failed) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
