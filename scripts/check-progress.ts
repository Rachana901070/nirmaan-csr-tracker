// Checks the milestone progress shown on project cards and the status view (Task 19a.2).
// Run: npm run check:progress. Creates one tagged test project, checks, then deletes it.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { db } from "../lib/db";
import { anyProgramId } from "./lib/hierarchy";
import { listProjects, parseProjectListParams } from "../lib/projects-list";
import { getMilestoneStatuses } from "../lib/status";
import { progressPercent } from "../lib/progress";

let failed = 0;
const expect = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const TAG = "ZZ Progress Check";

/** Independent count straight from SQL: milestones whose newest update is COMPLETED, per project. */
async function completedBySql(): Promise<Map<string, { completed: number; total: number }>> {
  const rows = await db.$queryRaw<{ projectId: string; total: bigint; completed: bigint }[]>`
    SELECT m."projectId",
           COUNT(*) AS total,
           COUNT(*) FILTER (WHERE latest.status = 'COMPLETED') AS completed
    FROM "Milestone" m
    LEFT JOIN LATERAL (
      SELECT pu.status FROM "ProgressUpdate" pu WHERE pu."milestoneId" = m.id ORDER BY pu."recordedAt" DESC LIMIT 1
    ) latest ON true
    GROUP BY m."projectId"`;
  return new Map(rows.map((r) => [r.projectId, { completed: Number(r.completed), total: Number(r.total) }]));
}

async function main() {
  expect("No milestones gives no percentage", progressPercent(0, 0) === null);
  expect("1 of 3 is 33%", progressPercent(1, 3) === 33);
  expect("2 of 3 is 67%", progressPercent(2, 3) === 67);
  expect("All done is 100%", progressPercent(4, 4) === 100);
  expect("Never above 100% or below 0%", progressPercent(9, 4) === 100 && progressPercent(-2, 4) === 0);

  const ops = await db.user.findFirstOrThrow({ where: { name: "Ananya Rao (demo)" } });
  const project = await db.project.create({
    data: {
      name: `${TAG} project`, programme: "Health", programId: await anyProgramId(), location: "Test", operationsManagerId: ops.id,
      startDate: new Date("2027-01-01"), endDate: new Date("2027-12-31"),
      milestones: {
        create: [
          { title: "Done", plannedDueDate: new Date("2027-02-01"), sortOrder: 1 },
          { title: "Done then corrected", plannedDueDate: new Date("2027-03-01"), sortOrder: 2 },
          { title: "No update", plannedDueDate: new Date("2027-04-01"), sortOrder: 3 },
        ],
      },
    },
    include: { milestones: { orderBy: { sortOrder: "asc" } } },
  });
  try {
    const [done, corrected] = project.milestones;
    const t = (min: number) => new Date(Date.now() - min * 60_000);
    const u = (milestoneId: string, status: "COMPLETED" | "ON_TRACK", at: Date, extra = {}) =>
      db.progressUpdate.create({ data: { milestoneId, status, note: "check", recordedById: ops.id, recordedAt: at, requestId: crypto.randomUUID(), ...extra } });
    await u(done.id, "ON_TRACK", t(60));
    await u(done.id, "COMPLETED", t(30));
    const wrong = await u(corrected.id, "COMPLETED", t(20));
    await u(corrected.id, "ON_TRACK", t(10), { correctsId: wrong.id, correctionReason: "check" }); // a newer correction wins

    const card = (await listProjects(parseProjectListParams({ q: TAG }))).rows[0];
    expect("Card counts only milestones whose latest update is Completed", card?.completedCount === 1 && card?.milestoneCount === 3, `${card?.completedCount} of ${card?.milestoneCount}`);
    expect("Card percentage is 33%", progressPercent(card.completedCount, card.milestoneCount) === 33);

    const statusRows = await getMilestoneStatuses({ projectId: project.id });
    const statusCompleted = statusRows.filter((r) => r.latest?.status === "COMPLETED").length;
    expect("Status view uses the same rule", statusCompleted === 1 && statusRows.length === 3);

    // Every project on every page against the independent SQL count.
    const sql = await completedBySql();
    const all = await listProjects(parseProjectListParams({ state: "all" }));
    let pages = all.pages, mismatches = 0, checked = 0;
    for (let page = 1; page <= pages; page++) {
      const res = page === 1 ? all : await listProjects(parseProjectListParams({ state: "all", page: String(page) }));
      pages = res.pages;
      for (const r of res.rows) {
        checked++;
        const s = sql.get(r.id) ?? { completed: 0, total: 0 };
        if (s.completed !== r.completedCount || s.total !== r.milestoneCount) mismatches++;
      }
    }
    expect(`All ${checked} projects match an independent SQL count`, mismatches === 0, `${mismatches} mismatches`);
  } finally {
    await db.project.delete({ where: { id: project.id } });
  }
  console.log(failed ? `\n${failed} check(s) failed` : "\nAll progress checks passed");
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
