// npm run check:ops-report (portal refinements, sections 10 and 11). No database or server needed.
// The Operations Manager report builder and its evidence workbook, on hand-made records:
//   - period accuracy: statuses as of the end date, nothing saved after the cutoff used, "in the period" means recorded in it;
//   - figures: completion, statuses, overdue, attention and updates match the records and match the evidence sheet;
//   - corrections: the original is marked superseded, the correction is effective, both appear in Corrections;
//   - exact text: notes, activities and captions come back from the .xlsx byte for byte, formulas never run;
//   - photos: only consent-confirmed photos on non-superseded updates recorded in the period, at most 4;
//   - an empty period says so; planned and completed activities are separate lists with no percentage.
import { buildOpsReport, makeReference, type OpsSourceProject, type OpsSourceUpdate } from "../lib/ops-report/build";
import { evidenceWorkbook, escapeCellText } from "../lib/ops-report/xlsx";
import { zip } from "../lib/zip";
import { readWorkbook, unzip } from "./lib/unzip";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || detail === "" ? "" : `  (${typeof detail === "string" ? detail : JSON.stringify(detail)})`}`);
};

const IST = (s: string) => new Date(`${s}+05:30`);
const D = (s: string) => new Date(`${s}T00:00:00Z`);
let n = 0;
const up = (milestone: string, at: string, status: OpsSourceUpdate["status"], note: string, extra: Partial<OpsSourceUpdate> = {}): OpsSourceUpdate & { m: string } => ({
  m: milestone, id: `u${++n}`, status, note, activitiesDone: null, expectedCompletionDate: null, recordedAt: IST(at),
  recordedById: "ops1", recordedByName: "Vikram Iyer", aiAssisted: false, correctsId: null, correctionReason: null, ...extra,
});

const TRICKY = "=HYPERLINK(\"http://x\",\"click\")  two  spaces\nnew line, ₹1,200 & <b>tags</b> _x0041_ \u0007bell";
const updates = [
  up("m1", "2026-10-05T10:00:00", "ON_TRACK", "Survey started in 3 villages."),
  up("m1", "2026-11-10T09:30:00", "COMPLETED", "Survey completed for all 12 villages.", { activitiesDone: "Household survey\n- 12 villages", aiAssisted: true }),
  up("m2", "2026-11-12T12:00:00", "DELAYED", TRICKY, { expectedCompletionDate: D("2027-01-15") }),
  up("m3", "2026-11-20T08:00:00", "AT_RISK", "Contractor slow, wrong count recorded."),
  up("m1", "2026-12-05T08:00:00", "ON_TRACK", "Saved after the period end: must not be used."),
];
const correction = up("m3", "2026-11-21T08:00:00", "AT_RISK", "Contractor slow; corrected count.", { correctsId: updates[3].id, correctionReason: "Wrong count" });
const all = [...updates, correction];

const projA: OpsSourceProject = {
  id: "pA", name: "Rural Sanitation, Nashik", verticalName: "WASH", programName: "Sanitation", location: "Nashik",
  startDate: D("2026-06-01"), endDate: D("2027-05-31"), state: "ACTIVE", operationsManagerName: "Vikram Iyer",
  milestones: [
    { id: "m1", title: "Baseline survey", sortOrder: 1, plannedDueDate: D("2026-11-15"), plannedActivities: ["Train surveyors"], createdAt: IST("2026-06-01T09:00:00"),
      updates: all.filter((u) => u.m === "m1"),
      photos: [
        { id: "ph1", progressUpdateId: updates[1].id, caption: "Survey team, village 4", width: 1200, height: 900, consentConfirmed: true, uploadedAt: IST("2026-11-10T09:40:00"), uploadedByName: "Vikram Iyer" },
        { id: "ph2", progressUpdateId: updates[1].id, caption: "No consent photo", width: 800, height: 600, consentConfirmed: false, uploadedAt: IST("2026-11-10T09:41:00"), uploadedByName: "Vikram Iyer" },
        { id: "ph0", progressUpdateId: updates[0].id, caption: "Before the period", width: 800, height: 600, consentConfirmed: true, uploadedAt: IST("2026-10-05T10:05:00"), uploadedByName: "Vikram Iyer" },
      ] },
    { id: "m2", title: "Toilet block construction", sortOrder: 2, plannedDueDate: D("2026-11-25"), plannedActivities: ["Dig pits", "=1+1 not a formula"], createdAt: IST("2026-06-01T09:00:00"),
      updates: all.filter((u) => u.m === "m2"), photos: [] },
    { id: "m3", title: "Handover to panchayat", sortOrder: 3, plannedDueDate: D("2027-03-01"), plannedActivities: [], createdAt: IST("2026-06-01T09:00:00"),
      updates: all.filter((u) => u.m === "m3"),
      photos: [{ id: "ph3", progressUpdateId: updates[3].id, caption: "On the superseded entry", width: 800, height: 600, consentConfirmed: true, uploadedAt: IST("2026-11-20T08:05:00"), uploadedByName: "Vikram Iyer" }] },
    { id: "m4", title: "Created after the period", sortOrder: 4, plannedDueDate: D("2027-04-01"), plannedActivities: [], createdAt: IST("2026-12-03T09:00:00"), updates: [], photos: [] },
  ],
};
const projB: OpsSourceProject = {
  id: "pB", name: "Girls' Education, Pune", verticalName: "Education", programName: "Schooling", location: "Pune",
  startDate: D("2026-01-01"), endDate: D("2026-12-31"), state: "ON_HOLD", operationsManagerName: "Vikram Iyer",
  milestones: [{ id: "b1", title: "Enrolment drive", sortOrder: 1, plannedDueDate: D("2026-08-30"), plannedActivities: ["Door to door visits"], createdAt: IST("2026-01-02T09:00:00"),
    updates: [up("b1", "2026-07-01T10:00:00", "ON_TRACK", "Drive started.")], photos: [] }],
};

const generatedAt = IST("2026-12-09T15:00:00");
const cutoff = IST("2026-11-30T23:59:59.999");
const reference = makeReference("rabcdef0123456789xyz", generatedAt);
const { content: c, evidence } = buildOpsReport({ reference, ownerName: "Vikram Iyer", periodStart: D("2026-11-01"), periodEnd: D("2026-11-30"), allAssigned: true, projects: [projA, projB], cutoff, generatedAt });

// ---- Reference and scope
expect("Reference format OMR-<date>-<6>", /^OMR-20261209-[0-9A-Z]{6}$/.test(reference), reference);
expect("Content and evidence carry the same reference", c.reference === reference && evidence.reference === reference);
expect("Both projects in the report, in name order", c.projects.map((p) => p.id).join() === "pB,pA", c.projects.map((p) => p.id));
const A = c.projects.find((p) => p.id === "pA")!;
const B = c.projects.find((p) => p.id === "pB")!;

// ---- Period accuracy
expect("Statuses as of the period end", c.asOf === "2026-11-30");
expect("A milestone created after the cutoff is left out", !A.milestones.some((m) => m.id === "m4"));
const m1 = A.milestones.find((m) => m.id === "m1")!;
expect("An update saved after the cutoff doesn't change the status (m1 stays Completed)", m1.status === "COMPLETED", m1.status);
expect("An update saved after the cutoff isn't listed in the period", !A.period.some((e) => e.note.includes("must not be used")));
expect("An update before the period isn't listed in the period", !A.period.some((e) => e.note.startsWith("Survey started")));
expect("Updates in period counts only November entries (4: m1, m2, m3 original, m3 correction)", A.metrics.updatesInPeriod === 4, A.metrics.updatesInPeriod);
expect("Project B: no updates in the period", B.metrics.updatesInPeriod === 0 && B.period.length === 0);
expect("Project B: current state kept as current information", B.stateNow === "ON_HOLD");
expect("Notes say what can't be reconstructed", c.notes.some((x) => /not keep earlier versions/i.test(x)) && c.notes.some((x) => /saved after the report's end date/i.test(x)));

// ---- Figures
expect("Completion: 1 of 3 milestones in project A (33%)", A.metrics.completed === 1 && A.metrics.milestones === 3 && A.metrics.percent === 33, A.metrics);
expect("Overdue: m2 is delayed and past its due date", A.metrics.overdue === 1 && A.milestones.find((m) => m.id === "m2")!.overdue);
expect("Attention: m2 delayed and m3 at risk", A.metrics.needAttention === 2, A.metrics.needAttention);
expect("Overview adds up across projects", c.overview.milestones === 4 && c.overview.completed === 1 && c.overview.projects === 2 && c.overview.updatesInPeriod === 4, c.overview);
expect("Overview overdue includes project B's past-due milestone", c.overview.overdue === 2, c.overview.overdue);
expect("Status counts add up to the milestone count", Object.values(c.overview.statusCounts).reduce((a, b) => a + b, 0) === c.overview.milestones);
expect("Expected completion date carried from the delayed update", A.milestones.find((m) => m.id === "m2")!.expectedCompletionDate === "2027-01-15");
expect("Key achievement: Baseline survey completed in the period", A.achievements.length === 1 && A.achievements[0].milestoneTitle === "Baseline survey");
expect("Completed activities: exact recorded text, one entry", A.completedActivities.length === 1 && A.completedActivities[0].text === "Household survey\n- 12 villages");
expect("Planned activities: only open milestones, as stored", A.planned.map((g) => g.milestoneTitle).join() === "Toilet block construction" && A.planned[0].items[1] === "=1+1 not a formula");
expect("No percentage is made from planned versus completed activities", !JSON.stringify(A.planned).includes("%") && !("activityPercent" in A));

// ---- Corrections
const orig = A.period.find((e) => e.id === updates[3].id)!;
expect("The corrected entry is marked superseded by the correction", orig?.supersededBy === correction.id, orig);
expect("m3 status comes from the correction", A.milestones.find((m) => m.id === "m3")!.note === "Contractor slow; corrected count.");
expect("AI-assisted flag carried", A.period.find((e) => e.id === updates[1].id)!.aiAssisted === true);

// ---- Photos
expect("Photos: only the consent-confirmed one on an in-period, effective update", A.photos.map((p) => p.id).join() === "ph1", A.photos.map((p) => p.id));

// ---- Evidence sheets
const sheet = (name: string) => evidence.sheets.find((s) => s.name === name)!;
expect("Evidence has the 8 sheets", ["Report information", "Projects", "Milestones", "Progress updates", "Planned activities", "Completed activities", "Photo evidence", "Corrections"].every((s) => !!sheet(s)));
const ups = sheet("Progress updates");
const col = (s: { columns: string[] }, name: string) => s.columns.indexOf(name);
const noteCol = col(ups, "Progress note (as recorded)");
expect("Every saved update of the scope is listed (incl. before the period and after the cutoff)", ups.rows.length === all.length + 1, ups.rows.length);
expect("Tricky note stored exactly in the evidence snapshot", ups.rows.some((r) => r[noteCol] === TRICKY));
const effCol = col(ups, "Effective or superseded");
expect("Superseded, effective and after-cutoff are labelled", ["Superseded by a correction", "Effective", "Saved after the cutoff: not used"].every((l) => ups.rows.some((r) => r[effCol] === l)));
const usedCol = col(ups, "Used for status as of end date");
expect("Exactly one update per reported milestone is marked as used for status", ups.rows.filter((r) => r[usedCol] === "Yes").length === 4, ups.rows.filter((r) => r[usedCol] === "Yes").length);
const inPeriodCol = col(ups, "Recorded in reporting period");
expect("Updates marked in period match the report's count", ups.rows.filter((r) => r[inPeriodCol] === "Yes").length === c.overview.updatesInPeriod);
const info = new Map(sheet("Report information").rows.map((r) => [String(r[0]), r[1]]));
expect("Report information: reference, period, cutoff", info.get("Report reference") === reference && info.get("Reporting period start") === "2026-11-01" && info.get("Reporting period end") === "2026-11-30" && info.get("Data cutoff (UTC, ISO 8601)") === cutoff.toISOString());
expect("Report information figures match the report", info.get("Milestones") === c.overview.milestones && info.get("Completed milestones") === c.overview.completed && info.get("Overdue") === c.overview.overdue && info.get("Updates recorded in the period") === c.overview.updatesInPeriod);
expect("Report information says it isn't independent verification", String(info.get("What this file is")).includes("not independent verification"));
expect("Corrections sheet pairs the original and the correction with the reason", sheet("Corrections").rows.length === 1 && sheet("Corrections").rows[0][0] === correction.id && sheet("Corrections").rows[0][1] === updates[3].id && sheet("Corrections").rows[0][10] === "Wrong count");
const photos = sheet("Photo evidence");
expect("Photo sheet lists all photos with consent and shown flags, no storage keys", photos.rows.length === 4 && !JSON.stringify(photos).match(/blob|https?:|fileUrl|thumbKey/i));
expect("Project B evidence rows exist with no updates in period", sheet("Projects").rows.some((r) => r[0] === "pB" && r[12] === 0));

// ---- Workbook bytes
const xlsx = evidenceWorkbook(evidence, generatedAt);
const wb = readWorkbook(xlsx);
expect("Workbook opens as a ZIP with the 8 sheets in order", wb.names.join("|") === evidence.sheets.map((s) => s.name).join("|"), wb.names);
const xUps = wb.sheets.get("Progress updates")!;
expect("Tricky note comes back from the .xlsx exactly", xUps.some((r) => r[noteCol] === TRICKY));
expect("Every sheet's rows match the snapshot exactly", evidence.sheets.every((s) => {
  const back = wb.sheets.get(s.name)!;
  return back.length === s.rows.length + 1 && s.rows.every((r, i) => r.every((v, j) => (v === null || v === "" ? "" : String(v)) === (back[i + 1][j] ?? "")));
}));
expect("No cell is a formula (no <f> element anywhere)", [...wb.raw.values()].every((x) => !/<f[ >]/.test(x)));
expect("Text starting with = is an inline string with the quote-prefix style", [...wb.raw.values()].some((x) => /<c r="[A-Z]+\d+" s="3" t="inlineStr"><is><t xml:space="preserve">=HYPERLINK/.test(x)));
expect("Header row frozen and filter on", /state="frozen"/.test(wb.raw.get("Progress updates")!) && /<autoFilter ref="A1:/.test(wb.raw.get("Progress updates")!));
expect("Excel escape: literal _x0041_ survives", escapeCellText("_x0041_") === "_x005F_x0041_");
expect("Control characters are escaped, not dropped", escapeCellText("a\u0007b") === "a_x0007_b");
const parts = unzip(xlsx);
expect("Workbook has content types, workbook, styles and core properties", ["[Content_Types].xml", "xl/workbook.xml", "xl/styles.xml", "docProps/core.xml"].every((p) => parts.has(p)));

// ---- ZIP writer
const z = unzip(zip([{ name: "a.txt", data: "hello" }, { name: "photos/ü.bin", data: new Uint8Array([0, 1, 2, 255]) }, { name: "big.txt", data: "x".repeat(10000) }]));
expect("ZIP round trip (stored, deflated, UTF-8 names, CRC checked)", z.get("a.txt")!.toString() === "hello" && z.get("photos/ü.bin")!.equals(Buffer.from([0, 1, 2, 255])) && z.get("big.txt")!.length === 10000);

// ---- Empty period
const empty = buildOpsReport({ reference: "OMR-X", ownerName: "V", periodStart: D("2025-01-01"), periodEnd: D("2025-01-31"), allAssigned: false, projects: [projA], cutoff: IST("2025-01-31T23:59:59"), generatedAt });
expect("A period before any milestone existed: no milestones, no updates, said plainly", empty.content.overview.milestones === 0 && empty.content.overview.updatesInPeriod === 0 && /No milestones were set up/.test(empty.content.intro));

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
