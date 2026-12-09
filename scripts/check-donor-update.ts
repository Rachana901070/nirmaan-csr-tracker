// Checks donor-update generation against the seed data (TC8, TC9, sources, audit). Run: npm run check:donor-update
// It creates drafts and a temporary donor, then removes everything it created.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { db } from "../lib/db";
import { generateDonorUpdate } from "../lib/donor-update/generate";
import { ValidationError } from "../lib/validation";

let failed = 0;
const expect = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

async function main() {
  const meera = await db.user.findFirstOrThrow({ where: { role: "PARTNERSHIPS" } });
  const user = { id: meera.id, name: meera.name, role: meera.role };
  const kestrel = await db.donor.findFirstOrThrow({ where: { name: { startsWith: "Kestrel" } } });
  const created: string[] = [];

  // TC8: only Kestrel's linked projects
  const du = await generateDonorUpdate(user, { donorId: kestrel.id, periodStart: "2026-09-01", periodEnd: "2026-12-31" });
  created.push(du.id);
  const full = await db.donorUpdate.findUniqueOrThrow({
    where: { id: du.id },
    include: { sources: { include: { progressUpdate: { include: { milestone: { include: { project: true } } } } } } },
  });
  const projectNames = [...new Set(full.sources.map((s) => s.progressUpdate.milestone.project.name))].sort();
  expect("TC8 sources come only from Kestrel's projects", projectNames.join("|") === "School WASH Upgrade, Nashik|Women's Tailoring Cooperative, Hubballi", projectNames.join(", "));
  expect("TC8 text names only Kestrel's projects", !/Pune|Sangli|Satara/.test(full.body));
  // Visual reports (Partnerships refinements, R4): sources are each milestone's latest update plus every update recorded in the period.
  const latestIds = (await db.milestone.findMany({
    where: { project: { donors: { some: { donorId: kestrel.id } }, state: "ACTIVE" } },
    select: { progressUpdates: { orderBy: { recordedAt: "desc" }, take: 1, select: { id: true } } },
  })).flatMap((m) => m.progressUpdates.map((u) => u.id));
  const sourceIds = new Set(full.sources.map((s) => s.progressUpdateId));
  expect("sources include the latest update of every updated milestone (7 of 8)", latestIds.length === 7 && latestIds.every((id) => sourceIds.has(id)), `${latestIds.length} latest, ${sourceIds.size} sources`);
  expect("every report section present for each project", ["## Overview", "## School WASH Upgrade, Nashik", "## Women's Tailoring Cooperative, Hubballi", "### Milestones", "### In this period", "### Challenges and risks", "### Next steps"].every((h) => full.body.includes(h)));
  expect("saved with its structured report and project scope", full.content !== null && full.allLinked);
  expect("'No update yet' milestone listed as such", full.body.includes("Monthly income report: No update yet"));
  expect("no donor email in the text", !full.body.includes("@"));
  expect("saved as DRAFT, not AI-drafted", full.status === "DRAFT" && !full.aiDrafted);
  const audit = await db.auditLog.findFirst({ where: { entityType: "DonorUpdate", entityId: du.id, action: "create" } });
  expect("audit row written with the draft (T12)", audit !== null);

  // TC9: donor with no projects -> refused, nothing saved
  const lonely = await db.donor.create({ data: { name: "Temporary donor (check script)", contactPerson: "-", contactEmail: "temp@example.com" } });
  let refused = false;
  try {
    await generateDonorUpdate(user, { donorId: lonely.id, periodStart: "2026-09-01", periodEnd: "2026-12-31" });
  } catch (e) {
    refused = e instanceof ValidationError && /no active projects/.test(e.message);
  }
  const count = await db.donorUpdate.count({ where: { donorId: lonely.id } });
  expect("TC9 donor with no projects is refused with a clear message, no draft saved", refused && count === 0);
  await db.donor.delete({ where: { id: lonely.id } });

  // Clean up the drafts this script made
  await db.auditLog.deleteMany({ where: { entityType: "DonorUpdate", entityId: { in: created } } });
  await db.donorUpdate.deleteMany({ where: { id: { in: created } } });

  console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} check(s) FAILED.`);
}

main()
  .catch((e) => { console.error(e); failed++; })
  .finally(async () => { await db.$disconnect(); process.exit(failed === 0 ? 0 : 1); });
