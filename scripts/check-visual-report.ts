// npm run check:visual-report (Partnerships refinements, R1, R2, R4, R7, R8). No network needed.
// Proves: statuses are replayed as of the period end; "during the period" lists only updates inside it; projects never mix;
// every figure matches the record; Edit wording can't change figures or add unconsented photos; AI wording is checked per
// project and can't cite another project's facts or add numbers; older text reports still work.
// Uses the seed data; creates donor updates, AI run rows and a test evidence row, then removes them.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { db } from "../lib/db";
import { buildReport, endOfLocalDay, type SourceProject } from "../lib/donor-update/report";
import { asReportContent } from "../lib/donor-update/report-types";
import { generateDonorUpdate } from "../lib/donor-update/generate";
import { applyAiDraft, editDonorReport, editDonorUpdate, regenerateDonorUpdate } from "../lib/donor-update/workflow";
import { buildReportFacts, checkReportSentences, narrativesFrom } from "../lib/ai/report-narrative";
import { ConflictError } from "../lib/errors";
import { ValidationError } from "../lib/validation";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || detail === "" ? "" : `  (${typeof detail === "string" ? detail : JSON.stringify(detail)})`}`);
};
const D = (k: string) => new Date(`${k}T00:00:00Z`);
const at = (k: string, hhmm = "10:00") => new Date(`${k}T${hhmm}:00+05:30`);
const upd = (id: string, status: "ON_TRACK" | "AT_RISK" | "DELAYED" | "COMPLETED" | "NOT_STARTED", when: Date, extra: Partial<{ note: string; activitiesDone: string; expected: Date }> = {}) => ({
  id, status, note: extra.note ?? `note ${id}`, activitiesDone: extra.activitiesDone ?? null, expectedCompletionDate: extra.expected ?? null, recordedAt: when, correctsId: null,
});

async function pure() {
  const projects: SourceProject[] = [
    {
      id: "pA", name: "Alpha School Project", verticalName: "Education", programName: "Literacy", location: "Pune", startDate: D("2026-06-01"), endDate: D("2027-03-31"),
      milestones: [
        { id: "a1", title: "Survey", sortOrder: 1, plannedDueDate: D("2026-08-30"), plannedActivities: [], createdAt: at("2026-06-01"), updates: [upd("u1", "COMPLETED", at("2026-08-20"))] },
        // On track inside the period, then delayed AFTER the period end: the report must say On track (R4).
        { id: "a2", title: "Build", sortOrder: 2, plannedDueDate: D("2026-12-20"), plannedActivities: ["Order cement"], createdAt: at("2026-06-01"),
          updates: [upd("u2", "ON_TRACK", at("2026-10-05"), { activitiesDone: "Site visit" }), upd("u3", "DELAYED", at("2026-12-02"), { expected: D("2027-01-30") })] },
        // Past its due date at the period end and not completed: overdue.
        { id: "a3", title: "Handover", sortOrder: 3, plannedDueDate: D("2026-11-15"), plannedActivities: [], createdAt: at("2026-06-01"), updates: [] },
        // Created after the period end with no update: not in the report.
        { id: "a4", title: "Later milestone", sortOrder: 4, plannedDueDate: D("2027-02-01"), plannedActivities: [], createdAt: at("2026-12-05"), updates: [] },
      ],
    },
    {
      id: "pB", name: "Beta Health Project", verticalName: "Healthcare", programName: "Community Health", location: "Sangli", startDate: D("2026-07-01"), endDate: D("2027-06-30"),
      milestones: [{ id: "b1", title: "Clinic camp", sortOrder: 1, plannedDueDate: D("2026-12-31"), plannedActivities: [], createdAt: at("2026-07-01"), updates: [upd("u4", "AT_RISK", at("2026-11-30", "23:30"))] }],
    },
  ];
  const r = buildReport({ donorName: "Test Donor", periodStart: D("2026-09-01"), periodEnd: D("2026-11-30"), allLinked: true, projects, now: at("2026-12-09") });
  const c = r.content;
  const A = c.projects.find((p) => p.id === "pA")!;
  const B = c.projects.find((p) => p.id === "pB")!;
  expect("R4: as-of date is the period end", c.asOf === "2026-11-30");
  expect("R4: status replayed as of the period end (later 'Delayed' ignored)", A.milestones.find((m) => m.id === "a2")!.status === "ON_TRACK");
  expect("R4: an update late on the last day (India time) counts", B.milestones[0].status === "AT_RISK");
  expect("Milestone created after the period end is left out", !A.milestones.some((m) => m.id === "a4"));
  expect("Overdue as of the period end is flagged", A.milestones.find((m) => m.id === "a3")!.overdue);
  expect("During the period: only updates recorded inside it", A.period.map((e) => e.id).join() === "u2", A.period.map((e) => e.id));
  expect("Lifetime completion (before the period) is not listed as period work", !A.period.some((e) => e.id === "u1"));
  expect("Completed milestone shows its completion date", A.milestones[0].completedOn === "2026-08-20");
  expect("Metrics: project A 1 of 3 completed, 33%", A.metrics.completed === 1 && A.metrics.milestones === 3 && A.metrics.percent === 33);
  expect("Metrics: need attention counts overdue and at risk", A.metrics.needAttention === 1 && B.metrics.needAttention === 1);
  expect("Overview adds the projects up", c.overview.milestones === 4 && c.overview.completed === 1 && c.overview.needAttention === 2 && c.overview.projects === 2);
  expect("Status counts add up to the milestones", Object.values(c.overview.statusCounts).reduce((a, b) => a + b, 0) === c.overview.milestones);
  expect("Projects never mix: each section has only its own milestones", A.milestones.every((m) => m.id.startsWith("a")) && B.milestones.every((m) => m.id.startsWith("b")));
  expect("Risks list only that project's milestones", A.risks.map((x) => x.milestoneTitle).join() === "Handover" && B.risks.map((x) => x.milestoneTitle).join() === "Clinic camp");
  expect("Next steps carry planned activities", A.nextSteps.some((n) => n.milestoneTitle === "Build" && n.plannedActivities.includes("Order cement")));
  expect("Sources: latest-as-of and period updates, never the post-period update", r.sourceIds.join() === "u1,u2,u4", r.sourceIds);
  const numbersOk = (text: string, allowed: number[]) => (text.match(/\b\d+\b/g) ?? []).every((n) => allowed.includes(Number(n)) || /^(20\d\d|[0-3]?\d)$/.test(n));
  expect("Fallback narratives use only report figures and dates", numbersOk(c.intro, [2, 4, 1, 2]) && numbersOk(A.narrative, [1, 3]));
  expect("Plain-text body has a section per project", r.body.includes("## Alpha School Project") && r.body.includes("## Beta Health Project"));
  expect("End of a local day is 23:59:59.999 India time", endOfLocalDay("2026-11-30").toISOString() === "2026-11-30T18:29:59.999Z", endOfLocalDay("2026-11-30").toISOString());
  const single = buildReport({ donorName: "Test Donor", periodStart: D("2026-09-01"), periodEnd: D("2026-11-30"), allLinked: false, projects: [projects[1]], now: at("2026-12-09") });
  expect("Single-project title names the project", single.title.includes("Beta Health Project"));
  expect("Older reports (no snapshot) are recognised as text reports", asReportContent(null) === null && asReportContent({ v: 99 }) === null);

  // ---- AI (R8): per-project checks
  const sheet = buildReportFacts(c);
  const aFact = sheet.facts.find((f) => f.id === "P1-M2")!;
  const good = [
    { section: "Overview", text: "Test Donor's report covers 2 projects.", factIds: ["O1"] },
    { section: "P1", text: "Build is on track.", factIds: ["P1-M2"] },
    { section: "P2", text: "Clinic camp is at risk.", factIds: ["P2-M1"] },
  ];
  const keys = c.projects.map((p) => p.key);
  expect("Fact sheet sections are Overview plus one per project", sheet.sections.length === 3 && keys.join() === "P1,P2");
  expect("Good per-project wording passes", checkReportSentences(good, sheet).passed, checkReportSentences(good, sheet).sentences.map((s) => s.problems));
  const cross = checkReportSentences([...good.slice(0, 2), { section: "P2", text: "Build is on track.", factIds: ["P1-M2"] }], sheet);
  expect("A project section citing another project's fact is refused", !cross.passed && /outside this project/.test(cross.sentences[2].problems.join()));
  const ov = checkReportSentences([{ section: "Overview", text: "Build is on track.", factIds: ["P1-M2"] }, good[1], good[2]], sheet);
  expect("The overview can't cite a single project's milestone fact", !ov.passed);
  const miss = checkReportSentences(good.slice(0, 2), sheet);
  expect("A missing project section makes the draft unusable", !miss.passed && miss.missing.length === 1);
  const num = checkReportSentences([good[0], { ...good[1], text: "Build is 90 percent done for 400 students." }, good[2]], sheet);
  expect("Invented numbers are refused", !num.passed);
  const w = narrativesFrom(good, c);
  expect("Narratives go to the right project", w.narratives.pA === "Build is on track." && w.narratives.pB === "Clinic camp is at risk." && w.intro.startsWith("Test Donor"));
  expect("Facts quote staff notes with no markup", !/[<>]/.test(aFact.text) && /Latest staff note: "/.test(aFact.text));
}

async function withDb() {
  const meera = await db.user.findFirstOrThrow({ where: { role: "PARTNERSHIPS" } });
  const user = { id: meera.id, name: meera.name, role: meera.role };
  const bright = await db.donor.findFirstOrThrow({ where: { name: { startsWith: "Brightwater" } }, include: { projects: { include: { project: true } } } });
  const project = bright.projects.find((p) => p.project.state === "ACTIVE")!.project;
  const otherProject = bright.projects.find((p) => p.projectId !== project.id)!.project;
  const created: string[] = [];
  const evidence: string[] = [];
  try {
    const du = await generateDonorUpdate(user, { donorId: bright.id, periodStart: "2026-09-01", periodEnd: "2026-11-30", allLinked: false, projectIds: [project.id] });
    created.push(du.id);
    const row = await db.donorUpdate.findUniqueOrThrow({ where: { id: du.id } });
    const c = asReportContent(row.content)!;
    const before = JSON.stringify({ ...c, intro: "", projects: c.projects.map((p) => ({ ...p, narrative: "", photos: [] })) });

    // Figures can't change through Edit wording (the schema has no field for them; extra fields are dropped).
    const edited = await editDonorReport(user, du.id, { version: row.version, title: row.title, intro: "New intro.", narratives: { [project.id]: "New narrative." }, photos: {}, ...({ overview: { completed: 99 } } as object) } as never);
    const c2 = asReportContent(edited.donorUpdate.content)!;
    const after = JSON.stringify({ ...c2, intro: "", projects: c2.projects.map((p) => ({ ...p, narrative: "", photos: [] })) });
    expect("R7: Edit wording changes the wording and nothing else", c2.intro === "New intro." && c2.projects[0].narrative === "New narrative." && before === after);
    expect("R7: the plain-text body follows the new wording", edited.donorUpdate.body.includes("New narrative."));

    let textRefused = false;
    try { await editDonorUpdate(user, du.id, { version: edited.donorUpdate.version, title: "x", body: "Totally new text with 99 schools." }); } catch (e) { textRefused = e instanceof ConflictError; }
    expect("R7: raw text edits are refused on a visual report", textRefused);

    // R2: photos must be consent-confirmed photos of this project.
    const upd = await db.progressUpdate.findFirstOrThrow({ where: { milestone: { projectId: project.id }, recordedAt: { lte: new Date("2026-11-30T18:29:59Z") } } });
    const otherUpd = await db.progressUpdate.findFirstOrThrow({ where: { milestone: { projectId: otherProject.id } } });
    const noConsent = await db.evidence.create({ data: { progressUpdateId: upd.id, fileUrl: "check/none.jpg", caption: "No consent (check)", consentConfirmed: false } });
    const elsewhere = await db.evidence.create({ data: { progressUpdateId: otherUpd.id, fileUrl: "check/other.jpg", caption: "Other project (check)", consentConfirmed: true } });
    const fine = await db.evidence.create({ data: { progressUpdateId: upd.id, fileUrl: "check/ok.jpg", caption: "Consented (check)", consentConfirmed: true } });
    evidence.push(noConsent.id, elsewhere.id, fine.id);
    const tryPhoto = async (id: string) => {
      const v = (await db.donorUpdate.findUniqueOrThrow({ where: { id: du.id } })).version;
      try { await editDonorReport(user, du.id, { version: v, title: row.title, intro: "New intro.", narratives: {}, photos: { [project.id]: [id] } }); return true; } catch (e) { return !(e instanceof ValidationError); }
    };
    expect("R2: a photo without consent is refused", !(await tryPhoto(noConsent.id)));
    expect("R2: another project's photo is refused", !(await tryPhoto(elsewhere.id)));
    expect("R2: a consented photo of this project is accepted", await tryPhoto(fine.id));
    const withPhoto = asReportContent((await db.donorUpdate.findUniqueOrThrow({ where: { id: du.id } })).content)!;
    expect("R2: the chosen photo is in the snapshot", withPhoto.projects[0].photos.map((p) => p.id).join() === fine.id);

    // R8: an AI draft changes only wording.
    const v = (await db.donorUpdate.findUniqueOrThrow({ where: { id: du.id } })).version;
    const run = await db.aiRun.create({
      data: { feature: "DONOR_NARRATIVE", model: "test", status: "SUCCESS", userId: user.id, donorUpdateId: du.id,
        output: { sentences: [], body: "x", sourceIds: [], intro: "AI intro.", narratives: { [project.id]: "AI narrative." } } },
    });
    const used = await applyAiDraft(user, du.id, { version: v, runId: run.id });
    const c3 = asReportContent(used.donorUpdate.content)!;
    expect("R8: AI wording replaces intro and narrative", c3.intro === "AI intro." && c3.projects[0].narrative === "AI narrative." && used.donorUpdate.aiDrafted);
    expect("R8: AI never changes figures, photos or tables", JSON.stringify(c3.projects[0].metrics) === JSON.stringify(c.projects[0].metrics) && c3.projects[0].photos.length === 1 && c3.projects[0].milestones.length === c.projects[0].milestones.length);
    const legacyRun = await db.aiRun.create({ data: { feature: "DONOR_NARRATIVE", model: "test", status: "SUCCESS", userId: user.id, donorUpdateId: du.id, output: { sentences: [], body: "## Summary\nOld style.", sourceIds: [] } } });
    let legacyRefused = false;
    try { await applyAiDraft(user, du.id, { version: used.donorUpdate.version, runId: legacyRun.id }); } catch (e) { legacyRefused = e instanceof ConflictError; }
    expect("R8: an old-style text AI draft can't overwrite a visual report", legacyRefused);

    // Older text report: stays text, and regenerating a draft turns it into a visual report of all linked projects.
    const legacy = await db.donorUpdate.create({
      data: { donorId: bright.id, periodStart: new Date("2026-09-01"), periodEnd: new Date("2026-11-30"), title: "Old text report (check)", body: "## Summary\nOld.", createdById: user.id },
    });
    created.push(legacy.id);
    expect("Older text report has no snapshot and keeps its text", asReportContent(legacy.content) === null && legacy.body === "## Summary\nOld." && legacy.allLinked);
    const regen = await regenerateDonorUpdate(user, legacy.id, legacy.version);
    const lc = asReportContent(regen.donorUpdate.content);
    expect("Regenerating an older draft makes a visual report of all linked projects", !!lc && lc.projects.length === bright.projects.filter((p) => p.project.state === "ACTIVE").length);
  } finally {
    await db.evidence.deleteMany({ where: { id: { in: evidence } } });
    await db.aiRun.deleteMany({ where: { donorUpdateId: { in: created } } });
    await db.auditLog.deleteMany({ where: { entityType: "DonorUpdate", entityId: { in: created } } });
    await db.donorUpdate.deleteMany({ where: { id: { in: created } } });
  }
}

async function main() {
  await pure();
  await withDb();
  console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} check(s) FAILED.`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
