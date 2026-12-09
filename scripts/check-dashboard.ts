// npm run check:dashboard (Task 19d). Recomputes the dashboard's numbers a second, independent way (SQL)
// and tests the provisional health rule and the "as of 30 days ago" replay. Read-only on the database.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { db } from "../lib/db";
import { getDashboard, loadDashboardData, milestoneAt, projectHealth, snapshot, TREND_DAYS, type MilestoneState } from "../lib/dashboard";
import { config } from "../lib/config";

let failed = 0;
function expect(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok || detail === undefined ? "" : ` (${JSON.stringify(detail)})`}`);
  if (!ok) failed++;
}
const DAY = 24 * 60 * 60 * 1000;
const ms = (over: Partial<MilestoneState>): MilestoneState => ({ id: "m", title: "M", status: "ON_TRACK", overdue: false, stale: false, ...over });

async function main() {
  // --- 1. The provisional health rule (19d-1: worst milestone wins) ---
  expect("No milestones gives 'No milestones yet'", projectHealth([]).health === "NO_MILESTONES");
  expect("All on track or completed gives On track", projectHealth([ms({}), ms({ status: "COMPLETED" })]).health === "ON_TRACK");
  expect("One at-risk milestone gives Needs attention", projectHealth([ms({}), ms({ status: "AT_RISK" })]).health === "ATTENTION");
  expect("One stale milestone gives Needs attention", projectHealth([ms({ stale: true })]).health === "ATTENTION");
  expect("One delayed milestone gives Off track, even beside at-risk ones", projectHealth([ms({ status: "AT_RISK" }), ms({ status: "DELAYED" })]).health === "OFF_TRACK");
  expect("An overdue milestone gives Off track", projectHealth([ms({ overdue: true })]).health === "OFF_TRACK");
  const why = projectHealth([ms({ title: "Survey", status: "DELAYED" })]);
  expect("The reason names the milestone", why.reasons[0] === "Survey: delayed", why.reasons);

  // --- 2. Replaying a past date ---
  const now = new Date();
  const m = {
    id: "x", title: "X", plannedDueDate: new Date(Date.UTC(2099, 0, 1)), createdAt: new Date(now.getTime() - 60 * DAY),
    updates: [
      { status: "COMPLETED" as const, recordedAt: new Date(now.getTime() - 2 * DAY) }, // newest first
      { status: "ON_TRACK" as const, recordedAt: new Date(now.getTime() - 40 * DAY) },
    ],
  };
  expect("Today the milestone counts as Completed", milestoneAt(m, now)?.status === "COMPLETED");
  expect("30 days ago it was still On track (later update ignored)", milestoneAt(m, new Date(now.getTime() - 30 * DAY))?.status === "ON_TRACK");
  expect("Before it was created it doesn't count", milestoneAt({ ...m, updates: [] }, new Date(now.getTime() - 90 * DAY)) === null);
  const corrected = { ...m, updates: [{ status: "ON_TRACK" as const, recordedAt: new Date(now.getTime() - 1 * DAY) }, ...m.updates] };
  expect("A newer correction wins from when it was saved", milestoneAt(corrected, now)?.status === "ON_TRACK" && milestoneAt(corrected, new Date(now.getTime() - 1.5 * DAY))?.status === "COMPLETED");

  // --- 3. Today's numbers against independent SQL ---
  const { current, previous, weeks } = await getDashboard(now);
  type Row = { status: string | null; recordedAt: Date | null; due: Date };
  const rows = await db.$queryRaw<Row[]>`
    SELECT lu.status::text AS status, lu."recordedAt", m."plannedDueDate" AS due
    FROM "Milestone" m JOIN "Project" p ON p.id = m."projectId" AND p.state = 'ACTIVE'
    LEFT JOIN LATERAL (SELECT u.status, u."recordedAt" FROM "ProgressUpdate" u WHERE u."milestoneId" = m.id ORDER BY u."recordedAt" DESC LIMIT 1) lu ON true`;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: config.timeZone }).format(now);
  const completed = rows.filter((r) => r.status === "COMPLETED").length;
  const open = rows.filter((r) => r.status !== "COMPLETED");
  const overdue = open.filter((r) => r.due.toISOString().slice(0, 10) < today).length;
  const fresh = open.filter((r) => r.recordedAt && Math.floor((now.getTime() - r.recordedAt.getTime()) / DAY) <= config.staleDays).length;
  expect("Milestones completed matches SQL", current.completed === completed && current.total === rows.length, { app: [current.completed, current.total], sql: [completed, rows.length] });
  expect("Progress % = completed ÷ total, rounded", current.progress === (rows.length ? Math.round((completed / rows.length) * 100) : null));
  expect("Overdue count matches SQL", current.overdue === overdue, { app: current.overdue, sql: overdue });
  expect("Fresh open milestones match SQL", current.fresh === fresh && current.open === open.length, { app: [current.fresh, current.open], sql: [fresh, open.length] });

  const [{ n: updates30 }] = await db.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM "ProgressUpdate" u JOIN "Milestone" m ON m.id = u."milestoneId" JOIN "Project" p ON p.id = m."projectId" AND p.state = 'ACTIVE'
    WHERE u."recordedAt" > ${new Date(now.getTime() - TREND_DAYS * DAY)} AND u."recordedAt" <= ${now}`;
  expect("Updates in the last 30 days match SQL", current.updatesInWindow === updates30, { app: current.updatesInWindow, sql: updates30 });
  const [{ n: updates56 }] = await db.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS n FROM "ProgressUpdate" u JOIN "Milestone" m ON m.id = u."milestoneId" JOIN "Project" p ON p.id = m."projectId" AND p.state = 'ACTIVE'
    WHERE u."recordedAt" > ${new Date(now.getTime() - 56 * DAY)} AND u."recordedAt" <= ${now}`;
  expect("The 8 weekly bars add up to the last 56 days", weeks.reduce((n, w) => n + w.count, 0) === updates56, { bars: weeks.map((w) => w.count), sql: updates56 });

  const healthTotal = Object.values(current.healthCounts).reduce((a, b) => a + b, 0);
  expect("Every active project gets exactly one health label", healthTotal === current.projects.length);
  expect("Every non-green project gives at least one reason", current.projects.every((p) => p.health === "ON_TRACK" || p.health === "NO_MILESTONES" || p.reasons.length > 0));
  const activeCount = await db.project.count({ where: { state: "ACTIVE" } });
  expect("The dashboard covers all active projects", current.projects.length === activeCount);

  // --- 4. The trend baseline is the same calculation at an earlier date ---
  const again = snapshot(await loadDashboardData(), new Date(now.getTime() - TREND_DAYS * DAY));
  expect("30-days-ago figures are reproducible", again.completed === previous.completed && again.overdue === previous.overdue && again.fresh === previous.fresh);

  console.log(failed ? `\n${failed} dashboard check(s) FAILED` : "\nAll dashboard checks passed");
  if (failed) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
