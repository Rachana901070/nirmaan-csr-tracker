// POST /api/demo-login { userId } -> one-tap sign-in as a seeded demo person (E2, P4).
// Only when DEMO_MODE=true; otherwise this route does not exist (404). It creates a normal Better Auth
// session by signing in with the shared demo password, so demo and real sign-in follow the same path.
import { db } from "@/lib/db";
import { auth } from "@/lib/auth";
import { apiError } from "@/lib/access";
import { isDemoMode } from "@/lib/demo-mode";
import { ROLE_HOME } from "@/lib/roles";

export async function POST(request: Request) {
  if (!isDemoMode()) return Response.json({ ok: false, error: "Not found." }, { status: 404 });
  try {
    const body = await request.json().catch(() => null);
    const userId = typeof body?.userId === "string" ? body.userId : null;
    if (!userId) return Response.json({ ok: false, error: "userId is required." }, { status: 400 });

    const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, role: true } });
    if (!user) return Response.json({ ok: false, error: "Unknown person. Reload the page." }, { status: 404 });

    const password = process.env.DEMO_USER_PASSWORD;
    if (!password) return Response.json({ ok: false, error: "Demo logins are not set up (DEMO_USER_PASSWORD)." }, { status: 500 });

    // nextCookies() in lib/auth.ts puts the session cookie on this response.
    await auth.api.signInEmail({ body: { email: user.email, password }, headers: request.headers });
    return Response.json({ ok: true, home: ROLE_HOME[user.role] });
  } catch (error) {
    return apiError(error);
  }
}
