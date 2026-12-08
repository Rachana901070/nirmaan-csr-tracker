// Checks in-app alerts (plan T17) against the seed data. Run: npm run check:alerts
// Creates one progress update and some alerts, then removes everything it created.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { alertProgressUpdate, syncDueAlerts, unreadAlertCount } from "../lib/alerts";

let failed = 0;
const expect = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const asUser = (u: { id: string; name: string; role: "OPERATIONS_MANAGER" | "PARTNERSHIPS" | "VIEWER" }) => ({ id: u.id, name: u.name, role: u.role });

async function main() {
  const startedAt = new Date();
  const farah = await db.user.findFirstOrThrow({ where: { name: { startsWith: "Farah" } } });
  const vikram = await db.user.findFirstOrThrow({ where: { name: { startsWith: "Vikram" } } });
  const meera = await db.user.findFirstOrThrow({ where: { name: { startsWith: "Meera" } } });
  const rohan = await db.user.findFirstOrThrow({ where: { name: { startsWith: "Rohan" } } });
  const viewer = await db.user.findFirstOrThrow({ where: { role: "VIEWER" } });
  let createdUpdateId: string | null = null;
  const users = [farah.id, vikram.id, meera.id, rohan.id, viewer.id];

  try {
    await db.alert.deleteMany({ where: { userId: { in: users } } });

    // ---- Due-date alerts
    await syncDueAlerts(asUser(farah));
    const f = await db.alert.findMany({ where: { userId: farah.id } });
    expect("Farah: 1 overdue alert (Cooperative registered)", f.filter((a) => a.type === "MILESTONE_OVERDUE").length === 1);
    expect("Farah: 2 stale alerts (25 and 18 days)", f.filter((a) => a.type === "MILESTONE_STALE").length === 2);
    expect("Farah's alerts link to her milestone pages", f.every((a) => a.href?.startsWith("/ops/milestones/")));

    await syncDueAlerts(asUser(farah));
    expect("Reloading creates no duplicates", (await db.alert.count({ where: { userId: farah.id } })) === f.length);

    await syncDueAlerts(asUser(vikram));
    const v = await db.alert.findMany({ where: { userId: vikram.id } });
    expect("Vikram: only his own milestones (1 stale, none overdue)", v.length === 1 && v[0].type === "MILESTONE_STALE", v.map((a) => a.message).join(" | "));

    await syncDueAlerts(asUser(meera));
    const m = await db.alert.findMany({ where: { userId: meera.id } });
    expect("Meera: overdue alert, but no stale alerts (those go to Ops)", m.some((a) => a.type === "MILESTONE_OVERDUE") && !m.some((a) => a.type === "MILESTONE_STALE"));
    const due = m.filter((a) => a.type === "DONOR_UPDATE_DUE");
    expect("Meera: one donor-update-due alert, for Kestrel (due in 4 days)", due.length === 1 && /Kestrel/.test(due[0].message), due.map((a) => a.message).join(" | "));

    await syncDueAlerts(asUser(viewer));
    expect("Viewer gets no alerts", (await db.alert.count({ where: { userId: viewer.id } })) === 0);

    // ---- On change: a new progress update alerts every Partnerships user, and resets the stale alert
    const bulk = await db.milestone.findFirstOrThrow({ where: { title: "First bulk order delivered" } });
    const pu = await db.progressUpdate.create({
      data: { milestoneId: bulk.id, requestId: randomUUID(), status: "ON_TRACK", note: "Check script update.", recordedById: farah.id },
    });
    createdUpdateId = pu.id;
    await alertProgressUpdate(pu.id);
    await alertProgressUpdate(pu.id); // a retry must not double it
    const pa = await db.alert.findMany({ where: { type: "PROGRESS_UPDATE_ADDED", entityId: pu.id } });
    expect("New update: one alert each for Meera and Rohan", pa.length === 2 && new Set(pa.map((a) => a.userId)).size === 2);
    expect("New update alert names who, what and the status", /Farah.*updated "First bulk order delivered".*On track/.test(pa[0].message), pa[0].message);

    const before = await db.alert.count({ where: { userId: farah.id, type: "MILESTONE_STALE" } });
    await syncDueAlerts(asUser(farah));
    const after = await db.alert.count({ where: { userId: farah.id, type: "MILESTONE_STALE" } });
    expect("After the update, no new stale alert for that milestone", after === before);

    // ---- Unread count and read
    const unread = await unreadAlertCount(meera.id);
    await db.alert.updateMany({ where: { userId: meera.id }, data: { readAt: new Date() } });
    expect("Unread count drops to 0 after marking read", unread > 0 && (await unreadAlertCount(meera.id)) === 0, `${unread} before`);
  } finally {
    await db.alert.deleteMany({ where: { userId: { in: users }, createdAt: { gte: startedAt } } });
    if (createdUpdateId) await db.progressUpdate.delete({ where: { id: createdUpdateId } });
  }

  console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
  process.exitCode = failed ? 1 : 0;
}

main().finally(() => db.$disconnect());
