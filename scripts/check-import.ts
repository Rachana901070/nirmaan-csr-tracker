// Checks the CSV import (plan T20, S-4). Run: npm run check:import
// Imports into the database through the same code as the API, then deletes what it created.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { AccessError } from "../lib/errors";
import { db } from "../lib/db";
import { parseCsv, rowsToObjects, toCsvLine } from "../lib/import/csv";
import { TEMPLATES, normaliseDate } from "../lib/import/templates";
import { checkImport, saveImport } from "../lib/import/import";

let failed = 0;
const expect = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const csv = (kind: "projects" | "milestones", rows: string[][]) => [TEMPLATES[kind].columns, ...rows].map(toCsvLine).join("\r\n");

async function main() {
  // Parser
  const t = parseCsv('﻿a,b,c\r\n"x, y","say ""hi""",\n\n1,2,3\n');
  expect("Parser: BOM, quoted commas, escaped quotes, blank lines", t.header.join("|") === "a|b|c" && t.rows.length === 2 && t.rows[0][0] === "x, y" && t.rows[0][1] === 'say "hi"' && t.rows[0][2] === "");
  let threw = false;
  try { parseCsv('a\n"open'); } catch { threw = true; }
  expect("Parser: an unclosed quote is refused", threw);
  threw = false;
  try { rowsToObjects(parseCsv("name,date\nx,y"), TEMPLATES.milestones.columns); } catch { threw = true; }
  expect("Wrong columns are refused before any row is checked", threw);
  expect("DD/MM/YYYY becomes YYYY-MM-DD", normaliseDate("5/4/2027") === "2027-04-05" && normaliseDate("2027-04-05") === "2027-04-05");

  const pa = await db.user.findFirstOrThrow({ where: { role: "PARTNERSHIPS" } });
  const ops = await db.user.findFirstOrThrow({ where: { name: "Ananya Rao (demo)" } });
  const otherOps = await db.user.findFirstOrThrow({ where: { name: "Vikram Iyer (demo)" } });
  const own = await db.project.findFirstOrThrow({ where: { operationsManagerId: ops.id } });
  const notOwn = await db.project.findFirstOrThrow({ where: { operationsManagerId: otherOps.id } });
  const createdProjects: string[] = [];

  try {
    // Template as downloaded must pass for each role
    const tplP = await checkImport(pa, csv("projects", TEMPLATES.projects.example.map((r) => [...r])));
    expect("Projects template example passes as downloaded", !!tplP.plan && tplP.rowErrors.length === 0, JSON.stringify(tplP.rowErrors));
    expect("Repeated project row becomes one project with two donors", tplP.plan?.kind === "projects" && tplP.plan.projects.length === 1 && tplP.plan.projects[0].donors.length === 2);

    // Bad projects file: several problems, nothing saved
    const before = await db.project.count();
    const bad = await checkImport(pa, csv("projects", [
      ["Import Test A", "Education", "Kolhapur", "2027-01-01", "2026-12-01", "Ananya Rao (demo)", "", "", ""], // end before start
      ["Import Test B", "Education", "Kolhapur", "2027-01-01", "2027-12-01", "Nobody Here", "", "", ""], // unknown ops
      ["Import Test C", "Education", "Kolhapur", "2027-01-01", "2027-12-01", "Ananya Rao (demo)", "Unknown Donor", "", ""], // unknown donor
      ["Import Test D", "Education", "Kolhapur", "2027-01-01", "2027-12-01", "Ananya Rao (demo)", "Kestrel Motors Foundation (fictional)", "WEEKLY", ""], // bad frequency
      [own.name, "Education", "Kolhapur", "2027-01-01", "2027-12-01", "Ananya Rao (demo)", "", "", ""], // duplicate of existing
      ["Import Test OK", "Education", "Kolhapur", "2027-01-01", "2027-12-01", "Ananya Rao (demo)", "", "", ""], // fine
    ]));
    expect("Every failing row is listed, with its spreadsheet row number", bad.rowErrors.map((r) => r.row).join(",") === "2,3,4,5,6", bad.rowErrors.map((r) => r.row).join(","));
    expect("A file with any failing row gives no plan to save", bad.plan === null);
    expect("Checking saves nothing", (await db.project.count()) === before);

    // Decision ms-2: only Partnerships import; an Operations Manager is refused for either template
    for (const kind of ["projects", "milestones"] as const) {
      let refused = false;
      try { await checkImport(ops, csv(kind, []), kind); } catch (e) { refused = e instanceof AccessError && e.status === 403; }
      expect(`An Ops Manager can't import ${kind} (403)`, refused);
    }
    const pOnMilestones = await checkImport(pa, csv("projects", [["X", "E", "L", "2027-01-01", "2027-02-01", "Ananya Rao (demo)", "", "", ""]]), "milestones");
    expect("A projects file uploaded as milestones is refused for its columns", pOnMilestones.fileError !== null && /columns/.test(pOnMilestones.fileError));

    // Good projects import
    const good = await checkImport(pa, csv("projects", [
      ["Import Test Project", "Education", "Kolhapur", "2027-01-01", "31/12/2027", "Ananya Rao (demo)", "Brightwater Industries CSR Trust (fictional)", "monthly", "2027-02-01"],
      ["Import Test Project", "Education", "Kolhapur", "2027-01-01", "31/12/2027", "Ananya Rao (demo)", "Kestrel Motors Foundation (fictional)", "", ""],
    ]));
    expect("A good projects file passes", !!good.plan, JSON.stringify(good.rowErrors));
    const saved = await saveImport(pa, good.plan!);
    expect("Projects import creates 1 project and 2 donor links", saved.created.projects === 1 && saved.created.donorLinks === 2);
    const proj = await db.project.findFirstOrThrow({ where: { name: "Import Test Project" }, include: { donors: true } });
    createdProjects.push(proj.id);
    expect("Imported project has the assigned Ops Manager and DD/MM date", proj.operationsManagerId === ops.id && proj.endDate.toISOString().startsWith("2027-12-31"));
    const audits = await db.auditLog.count({ where: { entityId: { in: [proj.id, ...proj.donors.map((d) => d.id)] }, action: "create" } });
    expect("Audit rows written for the project and both links", audits === 3);
    const again = await checkImport(pa, csv("projects", [["Import Test Project", "Education", "Kolhapur", "2027-01-01", "2027-12-31", "Ananya Rao (demo)", "", "", ""]]));
    expect("Importing the same file twice is refused, not duplicated", again.plan === null && /already exists/.test(again.rowErrors[0]?.messages.join(" ") ?? ""));

    // Milestones (Partnerships, ms-2): any project that isn't archived, duplicates refused, warning for dates outside
    const badM = await checkImport(pa, csv("milestones", [
      ["Import Test Project", "Survey", "2027-02-01"],
      ["Import Test Project", "survey", "2027-03-01"], // duplicate in file
      ["No Such Project", "Nowhere", "2027-03-01"], // unknown project
      ["Import Test Project", "Bad date", "2027-02-30"],
    ]), "milestones");
    expect("Milestones: duplicate, unknown project and bad date are listed", badM.rowErrors.map((r) => r.row).join(",") === "3,4,5", JSON.stringify(badM.rowErrors));
    expect("An unknown project is named as not matching", /doesn't match a project/.test(badM.rowErrors.find((r) => r.row === 4)?.messages[0] ?? ""));
    const anyProject = await checkImport(pa, csv("milestones", [[notOwn.name, "Partnerships can add to any project", "2027-03-01"]]), "milestones");
    expect("Partnerships can import milestones for any Ops Manager's project", !!anyProject.plan, JSON.stringify(anyProject.rowErrors));

    const alertsBefore = await db.alert.count({ where: { userId: ops.id, type: "MILESTONE_CHANGED" } });
    const goodM = await checkImport(pa, csv("milestones", [
      ["Import Test Project", "Site survey", "2027-02-01"],
      ["import test project", "Install panels", "15/03/2028"], // case-insensitive name; date after project end
    ]), "milestones");
    expect("A good milestones file passes, with a warning for the late date", !!goodM.plan && goodM.warnings.length === 1 && goodM.warnings[0].row === 3);
    const savedM = await saveImport(pa, goodM.plan!);
    const ms = await db.milestone.findMany({ where: { projectId: proj.id }, orderBy: { sortOrder: "asc" } });
    expect("Milestones import creates 2, in file order", savedM.created.milestones === 2 && ms.map((m) => m.title).join("|") === "Site survey|Install panels");
    expect("Imported milestones start with no planned activities (ms-3)", ms.every((m) => m.plannedActivities.length === 0));
    const mAudits = await db.auditLog.count({ where: { entityType: "Milestone", entityId: { in: ms.map((m) => m.id) }, actorId: pa.id } });
    expect("Audit row per imported milestone, by the Partnerships user", mAudits === 2);
    const alertsAfter = await db.alert.count({ where: { userId: ops.id, type: "MILESTONE_CHANGED" } });
    expect("One alert to the project's Ops Manager for the import (ms-5), not one per row", alertsAfter - alertsBefore === 1);
    const dupAgain = await checkImport(pa, csv("milestones", [["Import Test Project", "Site survey", "2027-02-01"]]), "milestones");
    expect("Re-importing an existing milestone is refused", dupAgain.plan === null);
  } finally {
    // Clean up: remove what this check created
    const ids = createdProjects;
    const milestoneIds = (await db.milestone.findMany({ where: { projectId: { in: ids } }, select: { id: true } })).map((m) => m.id);
    const linkIds = (await db.projectDonor.findMany({ where: { projectId: { in: ids } }, select: { id: true } })).map((l) => l.id);
    await db.auditLog.deleteMany({ where: { entityId: { in: [...ids, ...milestoneIds, ...linkIds] } } });
    await db.alert.deleteMany({ where: { entityId: { in: [...ids, ...milestoneIds] } } });
    await db.project.deleteMany({ where: { id: { in: ids } } });
  }

  console.log(failed ? `\n${failed} check(s) failed` : "\nAll import checks passed");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
