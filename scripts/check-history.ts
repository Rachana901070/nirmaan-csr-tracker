// Checks the milestone history (plan T19) against the seed data. Run: npm run check:history
// Changes one milestone's due date through the normal setup code, then puts it back.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { db } from "../lib/db";
import { getMilestoneHistory } from "../lib/history";
import { editMilestone } from "../lib/setup/setup";

let failed = 0;
const expect = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

async function main() {
  const camps = await db.milestone.findFirstOrThrow({ where: { title: "Health camps in 12 villages" } });
  const h = (await getMilestoneHistory(camps.id))!;
  const updates = h.events.filter((e) => e.kind === "update");
  const total = await db.progressUpdate.count({ where: { milestoneId: camps.id } });
  expect("Every progress update is in the history", updates.length === total, `${updates.length} of ${total}`);
  expect("Newest first", h.events.every((e, i) => i === 0 || h.events[i - 1].at >= e.at));
  const correction = updates.find((e) => e.kind === "update" && e.corrects);
  const corrected = updates.find((e) => e.kind === "update" && e.correctedAt);
  expect("The correction shows what it corrects and why", !!correction && correction.kind === "update" && /counted twice/.test(correction.corrects?.reason ?? ""));
  expect("The corrected entry is kept and marked", !!corrected);
  expect("Summary counts one correction", h.correctionCount === 1);

  // W3: a due-date change appears as a plan event
  const ops = await db.user.findUniqueOrThrow({ where: { id: (await db.project.findUniqueOrThrow({ where: { id: camps.projectId } })).operationsManagerId } });
  const user = { id: ops.id, name: ops.name, role: ops.role };
  const original = camps.plannedDueDate.toISOString().slice(0, 10);
  const moved = new Date(camps.plannedDueDate.getTime() + 7 * 86_400_000).toISOString().slice(0, 10);
  const startedAt = new Date();
  try {
    await editMilestone(user, camps.id, { plannedDueDate: moved });
    const h2 = (await getMilestoneHistory(camps.id))!;
    const plan = h2.events.find((e) => e.kind === "plan" && e.action === "update");
    expect(
      "A due-date change shows before and after",
      !!plan && plan.kind === "plan" && plan.changes.some((c) => c.field === "Planned due date" && c.from === original && c.to === moved),
      plan && plan.kind === "plan" ? JSON.stringify(plan.changes) : "none",
    );
  } finally {
    await editMilestone(user, camps.id, { plannedDueDate: original });
    await db.auditLog.deleteMany({ where: { entityType: "Milestone", entityId: camps.id, createdAt: { gte: startedAt } } });
  }

  expect("Unknown milestone gives null", (await getMilestoneHistory("nope")) === null);
  console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
  process.exitCode = failed ? 1 : 0;
}

main().finally(() => db.$disconnect());
