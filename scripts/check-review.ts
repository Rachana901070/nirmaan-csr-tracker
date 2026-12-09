// Checks the donor-update review rules (TC11 to TC15) against the seed data. Run: npm run check:review
// Creates a draft and one progress update, then removes everything it created.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { ConflictError } from "../lib/errors";
import { generateDonorUpdate } from "../lib/donor-update/generate";
import { approveDonorUpdate, editDonorReport, markDonorUpdateSent, newerUpdatesSince, regenerateDonorUpdate } from "../lib/donor-update/workflow";

// Reports are visual reports now (Partnerships refinements): wording is edited through editDonorReport (R7).
const wording = (version: number, title: string, intro: string) => ({ version, title, intro, narratives: {}, photos: {} });

let failed = 0;
const expect = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
async function conflict(fn: () => Promise<unknown>): Promise<string | null> {
  try {
    await fn();
    return null;
  } catch (e) {
    if (e instanceof ConflictError) return e.message;
    throw e;
  }
}

async function main() {
  const meera = await db.user.findFirstOrThrow({ where: { role: "PARTNERSHIPS" } });
  const user = { id: meera.id, name: meera.name, role: meera.role };
  const kestrel = await db.donor.findFirstOrThrow({ where: { name: { startsWith: "Kestrel" } } });
  const { id } = await generateDonorUpdate(user, { donorId: kestrel.id, periodStart: "2026-09-01", periodEnd: "2026-12-31" });
  let extraUpdateId: string | null = null;

  try {
    expect("mark as sent before approval is blocked", !!(await conflict(() => markDonorUpdateSent(user, id, { version: 1, sentTo: "a@example.com" }))));

    await editDonorReport(user, id, wording(1, "Edited title", "Edited."));
    expect("TC14 save from an out-of-date screen is refused", !!(await conflict(() => editDonorReport(user, id, wording(1, "Tab 2", "Tab two.")))));

    await approveDonorUpdate(user, id, 2);
    const edited = await editDonorReport(user, id, wording(3, "Edited after approval", "Again."));
    expect("TC11 edit after approval returns it to draft", edited.returnedToDraft && edited.donorUpdate.status === "DRAFT" && edited.donorUpdate.approvedAt === null);

    await approveDonorUpdate(user, id, 4);
    const sent = await markDonorUpdateSent(user, id, { version: 5, sentTo: "foundation@kestrel.example.com" });
    const again = await conflict(() => markDonorUpdateSent(user, id, { version: 6, sentTo: "other@example.com" }));
    const after = await db.donorUpdate.findUniqueOrThrow({ where: { id } });
    expect("TC12 second mark-as-sent is blocked; first date and recipient kept",
      !!again && after.sentAt?.getTime() === sent.donorUpdate.sentAt?.getTime() && after.sentTo === "foundation@kestrel.example.com");
    expect("a sent update can't be edited (E12)", !!(await conflict(() => editDonorReport(user, id, wording(6, "x", "Sent change.")))));

    const actions = (await db.auditLog.findMany({ where: { entityId: id }, orderBy: { createdAt: "asc" } })).map((a) => a.action);
    expect("TC15 audit row for every status change", actions.join(",") === "create,edit,approve,edit_returned_to_draft,approve,mark_sent", actions.join(", "));

    // TC13 on a fresh draft
    const fresh = await generateDonorUpdate(user, { donorId: kestrel.id, periodStart: "2026-09-01", periodEnd: "2026-12-31" });
    const freshRow = await db.donorUpdate.findUniqueOrThrow({ where: { id: fresh.id } });
    const before = await newerUpdatesSince(freshRow);
    const milestone = await db.milestone.findFirstOrThrow({ where: { title: { startsWith: "Toilet blocks" } }, include: { project: true } });
    extraUpdateId = (await db.progressUpdate.create({
      data: { milestoneId: milestone.id, status: "DELAYED", note: "Check script: cement slipped.", expectedCompletionDate: new Date("2026-12-28T00:00:00Z"), recordedById: milestone.project.operationsManagerId, requestId: randomUUID() },
    })).id;
    const afterCount = await newerUpdatesSince(freshRow);
    expect("TC13 a new Ops update after the draft shows as 'newer updates'", before === 0 && afterCount === 1, `${before} -> ${afterCount}`);
    const regen = await regenerateDonorUpdate(user, fresh.id, 1);
    expect("regenerate picks up the new update", regen.donorUpdate.body.includes("Toilet blocks built in 5 schools: Delayed") && (await newerUpdatesSince(regen.donorUpdate)) === 0);
    await db.auditLog.deleteMany({ where: { entityId: fresh.id } });
    await db.donorUpdate.delete({ where: { id: fresh.id } });
  } finally {
    await db.auditLog.deleteMany({ where: { entityId: id } });
    await db.donorUpdate.delete({ where: { id } });
    if (extraUpdateId) await db.progressUpdate.delete({ where: { id: extraUpdateId } });
  }
  console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} check(s) FAILED.`);
}

main()
  .catch((e) => { console.error(e); failed++; })
  .finally(async () => { await db.$disconnect(); process.exit(failed === 0 ? 0 : 1); });
