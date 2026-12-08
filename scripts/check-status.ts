// Checks the Task 6 freshness rules (no database) and the latest-status query (against the seed data).
// Run: npm run check:status   (run "npm run db:seed" first so the dates line up)
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { formatDate, formatDateTime, formatDue, getFreshness, localDateKey } from "../lib/freshness";
import { getMilestoneStatuses, needsAttention, sortForOpsHome, summarise } from "../lib/status";
import { db } from "../lib/db";

let failed = 0;
function expect(name: string, ok: boolean, detail = "") {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

const settings = { staleDays: 14, dueSoonDays: 7, timeZone: "Asia/Kolkata" };
const d = (s: string) => new Date(`${s}T00:00:00Z`);

async function main() {
  console.log("Freshness rules (fixed clock: 8 Dec 2026, 10:00 am India time)");
  const now = new Date("2026-12-08T04:30:00Z");

  const never = getFreshness({ plannedDueDate: d("2026-12-20"), latest: null }, now, settings);
  expect("no update yet: lastUpdatedAt is null, not stale", never.lastUpdatedAt === null && !never.isStale);

  const stale = getFreshness({ plannedDueDate: d("2027-01-30"), latest: { status: "ON_TRACK", recordedAt: new Date("2026-11-20T04:30:00Z") } }, now, settings);
  expect("18 days without update is stale", stale.isStale && stale.daysSinceUpdate === 18);

  const edge = getFreshness({ plannedDueDate: d("2027-01-30"), latest: { status: "ON_TRACK", recordedAt: new Date("2026-11-24T04:30:00Z") } }, now, settings);
  expect("exactly 14 days is not yet stale", !edge.isStale && edge.daysSinceUpdate === 14);

  const doneOld = getFreshness({ plannedDueDate: d("2026-09-01"), latest: { status: "COMPLETED", recordedAt: new Date("2026-08-30T04:30:00Z") } }, now, settings);
  expect("completed long ago is neither stale nor overdue", !doneOld.isStale && !doneOld.isOverdue);

  const overdue = getFreshness({ plannedDueDate: d("2026-12-07"), latest: { status: "AT_RISK", recordedAt: new Date("2026-12-05T04:30:00Z") } }, now, settings);
  expect("due yesterday and not completed is overdue", overdue.isOverdue && overdue.dueInDays === -1);

  const neverOverdue = getFreshness({ plannedDueDate: d("2026-12-01"), latest: null }, now, settings);
  expect("never updated and past due is overdue", neverOverdue.isOverdue);

  const today = getFreshness({ plannedDueDate: d("2026-12-08"), latest: null }, now, settings);
  expect("due today is due soon, not overdue", today.isDueSoon && !today.isOverdue && formatDue(today) === "Due today");

  // E8: 8 Dec 11:00 pm UTC is already 9 Dec in India
  const lateUtc = new Date("2026-12-08T23:00:00Z");
  expect("India date used for 'today' (E8)", localDateKey(lateUtc, "Asia/Kolkata") === "2026-12-09", localDateKey(lateUtc, "Asia/Kolkata"));
  const dueToday = getFreshness({ plannedDueDate: d("2026-12-08"), latest: null }, lateUtc, settings);
  expect("so a milestone due 8 Dec is overdue at 4:30 am India time on 9 Dec", dueToday.isOverdue);

  expect("times shown in India time", formatDateTime(now, "Asia/Kolkata").includes("10:00"), formatDateTime(now, "Asia/Kolkata"));
  expect("dates shown without shifting a day", formatDate(d("2026-12-15")) === "15 Dec 2026", formatDate(d("2026-12-15")));

  console.log("\nLatest-status query against the seed data");
  const rows = await getMilestoneStatuses();
  const find = (title: string) => rows.find((r) => r.milestone.title === title);
  expect("20 milestones in total", rows.length === 20, String(rows.length));

  const coop = find("Cooperative registered");
  expect("Hubballi 'Cooperative registered' is Delayed, overdue and stale",
    coop?.latest?.status === "DELAYED" && coop.freshness.isOverdue && coop.freshness.isStale);

  const toilets = find("Toilet blocks built in 5 schools");
  expect("Nashik 'Toilet blocks' is At risk and due soon, not stale",
    toilets?.latest?.status === "AT_RISK" && toilets.freshness.isDueSoon && !toilets.freshness.isStale);

  const camps = find("Health camps in 12 villages");

  const campUpdates = camps
    ? await db.progressUpdate.findMany({
        where: { milestoneId: camps.milestone.id },
        orderBy: { recordedAt: "desc" },
      })
    : [];

  const newest = campUpdates[0];

  const correction = campUpdates.find(
    (u) => u.correctsId !== null
  );

  expect("TC7: original correction and corrected entry are preserved",
    !!correction && campUpdates.some(
      (u) => u.id === correction.correctsId
    ));

  expect("TC7: newest progress update is current",
    !!newest && camps?.latest?.id === newest.id);

  expect("TC7: correction flag matches the current entry",
    !!newest && camps?.latest?.isCorrection ===
      (newest.correctsId !== null));

  expect("Pune 'Mid-course assessment' has no update yet", find("Mid-course assessment")?.latest === null);

  const s = summarise(rows);
  expect("3 stale, 1 overdue, 3 with no update", s.stale === 3 && s.overdue === 1 && s.NO_UPDATE === 3, JSON.stringify(s));

  const vikram = await db.user.findFirstOrThrow({ where: { name: { startsWith: "Vikram" } } });
  const mine = await getMilestoneStatuses({ operationsManagerId: vikram.id });
  expect("Vikram sees only his 8 milestones", mine.length === 8 && mine.every((r) => r.project.operationsManagerName === vikram.name));

  const kestrel = await db.donor.findFirstOrThrow({ where: { name: { startsWith: "Kestrel" } } });
  const kRows = await getMilestoneStatuses({ donorId: kestrel.id });
  const kProjects = [...new Set(kRows.map((r) => r.project.name))].sort();
  expect("Kestrel filter gives only Nashik and Hubballi (A4)", kProjects.length === 2 && kProjects[0].startsWith("School WASH") && kProjects[1].startsWith("Women's"), kProjects.join(", "));

  const opsOrder = sortForOpsHome(mine);
  expect("Ops home order puts open, soonest-due first and completed last",
    opsOrder[0].milestone.title === "Toilet blocks built in 5 schools" && opsOrder.at(-1)?.latest?.status === "COMPLETED",
    opsOrder.map((r) => r.milestone.title).slice(0, 3).join(" | "));

  // ---- T16: stale and overdue flags drive the Ops home order and "Needs attention"
  const all = await getMilestoneStatuses({});
  const staleRows = all.filter((r) => r.freshness.isStale);
  expect("seed has at least one stale milestone", staleRows.length > 0, `${staleRows.length} stale`);
  expect("every stale milestone needs attention", staleRows.every(needsAttention));
  expect("no completed milestone needs attention", all.filter((r) => r.latest?.status === "COMPLETED").every((r) => !needsAttention(r)));
  const quiet = all.find((r) => r.latest && r.latest.status !== "COMPLETED" && !r.freshness.isStale && !r.freshness.isOverdue && !r.freshness.isDueSoon);
  expect("a fresh, not-due-soon milestone does not need attention", !quiet || !needsAttention(quiet));
  const order = sortForOpsHome(all).map((r) =>
    r.latest?.status === "COMPLETED" ? 4 : r.freshness.isOverdue ? 0 : r.freshness.isDueSoon ? 1 : r.freshness.isStale ? 2 : 3,
  );
  expect("Ops order: overdue, due soon, stale, the rest, completed last", order.every((v, i) => i === 0 || order[i - 1] <= v), order.join(""));

  console.log("\nSample rows:");
  for (const r of rows.slice(4, 8)) {
    const f = r.freshness;
    console.log(`  ${r.project.name} / ${r.milestone.title}: ${r.latest?.status ?? "NO UPDATE YET"}` +
      `${f.isOverdue ? " [OVERDUE]" : ""}${f.isStale ? " [STALE]" : ""}  ${formatDue(f)}` +
      `${f.lastUpdatedAt ? `, updated ${formatDateTime(f.lastUpdatedAt)} by ${r.latest?.recordedByName}` : ""}`);
  }

  console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} check(s) FAILED.`);
}

main()
  .catch((e) => { console.error(e); failed++; })
  .finally(async () => { await db.$disconnect(); process.exit(failed === 0 ? 0 : 1); });