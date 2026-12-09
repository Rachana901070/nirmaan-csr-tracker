// Builds the Operations Manager report and its evidence sheets from recorded entries (portal refinements, 10 and 11).
// Pure functions: same data in, same report out, so the check scripts can test them without a database.
//   - Statuses and milestone figures reuse the donor report builder (buildReport), so both reports calculate alike:
//     each milestone's status is its newest update saved on or before the data cutoff (period end, or now).
//   - "During the period" uses only updates recorded inside the period. Nothing after the cutoff is read.
//   - The evidence sheets copy the stored values as they are: notes and activities are never trimmed or reworded.
import type { MilestoneStatus } from "@/generated/prisma/enums";
import { config } from "@/lib/config";
import { dbDateKey, formatDate, localDateKey } from "@/lib/freshness";
import { STATUS_LABELS } from "@/lib/validation/common";
import { buildReport, projectNarrative, statusLabel, type SourceProject } from "@/lib/donor-update/report";
import type { ProjectSection } from "@/lib/donor-update/report-types";
import {
  OPS_PHOTOS_PER_PROJECT,
  OPS_REPORT_VERSION,
  type Cell,
  type EvidenceSheet,
  type OpsEvidence,
  type OpsMetrics,
  type OpsProjectSection,
  type OpsReportContent,
} from "./types";

export type OpsSourceUpdate = {
  id: string;
  status: MilestoneStatus;
  note: string;
  activitiesDone: string | null;
  expectedCompletionDate: Date | null;
  recordedAt: Date;
  recordedById: string;
  recordedByName: string;
  aiAssisted: boolean;
  correctsId: string | null;
  correctionReason: string | null;
};

export type OpsSourcePhoto = {
  id: string;
  progressUpdateId: string;
  caption: string;
  width: number | null;
  height: number | null;
  consentConfirmed: boolean;
  uploadedAt: Date;
  uploadedByName: string | null;
};

export type OpsSourceMilestone = {
  id: string;
  title: string;
  sortOrder: number;
  plannedDueDate: Date;
  plannedActivities: string[];
  createdAt: Date;
  /** Every update saved up to the generation moment (later corrections included, to show what superseded what). */
  updates: OpsSourceUpdate[];
  photos: OpsSourcePhoto[];
};

export type OpsSourceProject = {
  id: string;
  name: string;
  verticalName: string;
  programName: string;
  location: string;
  startDate: Date;
  endDate: Date;
  state: "ACTIVE" | "ON_HOLD" | "COMPLETED" | "ARCHIVED";
  operationsManagerName: string;
  milestones: OpsSourceMilestone[];
};

export type OpsBuildInput = {
  reference: string;
  ownerName: string;
  periodStart: Date;
  periodEnd: Date;
  allAssigned: boolean;
  projects: OpsSourceProject[];
  /** Statuses are taken as of this moment and nothing saved after it is used. */
  cutoff: Date;
  generatedAt: Date;
};

export type OpsBuildResult = { content: OpsReportContent; evidence: OpsEvidence };

const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
const keyDate = (k: string) => formatDate(new Date(`${k}T00:00:00Z`));
const yes = (b: boolean) => (b ? "Yes" : "No");

/** Local date and time, e.g. "2026-12-09 14:05:32", in the app's time zone. */
export function localStamp(moment: Date, timeZone: string = config.timeZone): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(moment);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")}`;
}

/** A readable reference that is unique per report: OMR-<date>-<6 characters of the record id>. */
export function makeReference(id: string, at: Date): string {
  const tail = id.replace(/[^a-z0-9]/gi, "").slice(-6).toUpperCase().padStart(6, "0");
  return `OMR-${localDateKey(at).replaceAll("-", "")}-${tail}`;
}

export function buildOpsReport(input: OpsBuildInput): OpsBuildResult {
  const at = input.cutoff;
  const startKey = dbDateKey(input.periodStart);
  const endKey = dbDateKey(input.periodEnd);

  // 1. Figures, milestone rows, period entries, risks and next steps: the shared builder, fed only records up to the cutoff.
  // Projects in name order, whatever order they were read in, so the same scope always gives the same report.
  input = { ...input, projects: [...input.projects].sort((x, y) => x.name.localeCompare(y.name) || x.id.localeCompare(y.id)) };
  const known: SourceProject[] = input.projects.map((p) => ({
    id: p.id, name: p.name, verticalName: p.verticalName, programName: p.programName, location: p.location,
    startDate: p.startDate, endDate: p.endDate,
    milestones: p.milestones.map((m) => ({
      id: m.id, title: m.title, sortOrder: m.sortOrder, plannedDueDate: m.plannedDueDate, plannedActivities: m.plannedActivities, createdAt: m.createdAt,
      updates: m.updates.filter((u) => u.recordedAt <= at).map((u) => ({
        id: u.id, status: u.status, note: u.note, activitiesDone: u.activitiesDone, expectedCompletionDate: u.expectedCompletionDate,
        recordedAt: u.recordedAt, correctsId: u.correctsId,
      })),
    })),
  }));
  // buildReport takes "now" to decide the as-of moment; passing the cutoff keeps both the same.
  const base = buildReport({ donorName: "", periodStart: input.periodStart, periodEnd: input.periodEnd, allLinked: input.allAssigned, projects: known, now: at });

  const byId = new Map(input.projects.map((p) => [p.id, p]));
  const projects: OpsProjectSection[] = base.content.projects.map((s) => opsSection(s, byId.get(s.id)!, at, startKey, endKey));

  const all = projects.flatMap((p) => p.milestones);
  const overview = {
    ...base.content.overview,
    overdue: all.filter((m) => m.overdue).length,
    projects: projects.length,
  };

  const content: OpsReportContent = {
    v: OPS_REPORT_VERSION,
    kind: "ops",
    reference: input.reference,
    ownerName: input.ownerName,
    periodStart: startKey,
    periodEnd: endKey,
    asOf: base.content.asOf,
    generatedOn: localDateKey(input.generatedAt),
    dataCutoff: at.toISOString(),
    allAssigned: input.allAssigned,
    overview,
    intro: "",
    projects,
    notes: reportNotes(input, at),
  };
  content.intro = opsIntro(content);
  return { content, evidence: buildEvidence(input, content) };
}

function opsSection(s: ProjectSection, src: OpsSourceProject, at: Date, startKey: string, endKey: string): OpsProjectSection {
  const updates = src.milestones.flatMap((m) => m.updates.map((u) => ({ ...u, milestoneTitle: m.title })));
  const known = updates.filter((u) => u.recordedAt <= at);
  const supersededBy = new Map<string, string>();
  for (const u of [...known].sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime())) if (u.correctsId) supersededBy.set(u.correctsId, u.id);
  const byUpdate = new Map(known.map((u) => [u.id, u]));
  const inPeriod = (d: Date) => {
    const k = localDateKey(d);
    return k >= startKey && k <= endKey;
  };

  const period = s.period.map((e) => ({ ...e, supersededBy: supersededBy.get(e.id) ?? null, aiAssisted: byUpdate.get(e.id)?.aiAssisted ?? false }));
  // Achievements: milestones whose status (as of the end date) is Completed, from an update recorded in the period.
  const achievements = s.milestones.flatMap((m) => {
    if (m.status !== "COMPLETED") return [];
    const latest = (src.milestones.find((x) => x.id === m.id)?.updates ?? [])
      .filter((u) => u.recordedAt <= at)
      .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())[0];
    return latest && inPeriod(latest.recordedAt) ? [{ updateId: latest.id, milestoneTitle: m.title, completedOn: localDateKey(latest.recordedAt) }] : [];
  });
  const completedActivities = period
    .filter((e) => e.activitiesDone && !e.supersededBy)
    .map((e) => ({ updateId: e.id, milestoneTitle: e.milestoneTitle, recordedOn: e.recordedOn, text: e.activitiesDone! }));
  const open = new Set(s.milestones.filter((m) => m.status !== "COMPLETED").map((m) => m.id));
  const planned = [...src.milestones]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title))
    .filter((m) => open.has(m.id) && m.plannedActivities.length > 0)
    .map((m) => ({ milestoneTitle: m.title, items: m.plannedActivities }));

  // Photos: consent confirmed, on updates recorded in the period and up to the cutoff, not on a superseded entry. Newest first.
  const photos = src.milestones
    .flatMap((m) => m.photos.map((ph) => ({ ph, u: byUpdate.get(ph.progressUpdateId) })))
    .filter(({ ph, u }) => ph.consentConfirmed && u && inPeriod(u.recordedAt) && !supersededBy.has(u.id))
    .sort((a, b) => b.u!.recordedAt.getTime() - a.u!.recordedAt.getTime())
    .slice(0, OPS_PHOTOS_PER_PROJECT)
    .map(({ ph, u }) => ({ id: ph.id, caption: ph.caption, width: ph.width, height: ph.height, recordedOn: localDateKey(u!.recordedAt) }));

  const metrics: OpsMetrics = { ...s.metrics, overdue: s.milestones.filter((m) => m.overdue).length };
  const section: OpsProjectSection = {
    id: s.id, key: s.key, name: s.name, vertical: s.vertical, program: s.program, location: s.location,
    startDate: s.startDate, endDate: s.endDate, stateNow: src.state,
    metrics, milestones: s.milestones, period, achievements, completedActivities, planned,
    risks: s.risks, nextSteps: s.nextSteps, narrative: "", photos,
  };
  section.narrative = projectNarrative({ ...s, narrative: "" });
  return section;
}

export function opsIntro(c: OpsReportContent): string {
  const o = c.overview;
  const covers = c.projects.length === 1 ? c.projects[0].name : plural(o.projects, "project");
  return [
    `This internal report covers ${covers} managed by ${c.ownerName}, for ${keyDate(c.periodStart)} to ${keyDate(c.periodEnd)}.`,
    o.milestones === 0
      ? "No milestones were set up by the end of the period."
      : `As of ${keyDate(c.asOf)}, ${o.completed} of ${plural(o.milestones, "milestone")} ${o.completed === 1 ? "is" : "are"} completed${o.needAttention ? ` and ${o.needAttention} ${o.needAttention === 1 ? "needs" : "need"} attention` : ""}.`,
    `${plural(o.updatesInPeriod, "progress update")} ${o.updatesInPeriod === 1 ? "was" : "were"} recorded during the period.`,
  ].join(" ");
}

function reportNotes(input: OpsBuildInput, at: Date): string[] {
  const notes = [
    "Milestone statuses are the latest update saved on or before the report's end date. Updates saved later are not used.",
    "Milestone titles, due dates and planned activities are shown as stored when the report was generated. The portal does not keep earlier versions of them.",
    "Voice notes are not stored: an update made by voice is exported as the saved text. AI-assisted updates are marked where the record says so.",
  ];
  const later = input.projects.some((p) => p.milestones.some((m) => m.updates.some((u) => u.recordedAt > at)));
  if (later) notes.push("Some updates were saved after the report's end date. They are left out of the figures and listed in the evidence file for transparency.");
  if (input.projects.some((p) => p.state !== "ACTIVE")) notes.push("A project's current state (for example On hold) is today's value, not its state during the period.");
  return notes;
}

// ---------- Evidence sheets (section 11) ----------

function buildEvidence(input: OpsBuildInput, c: OpsReportContent): OpsEvidence {
  const at = input.cutoff;
  const tz = config.timeZone;
  const inPeriod = (d: Date) => {
    const k = localDateKey(d);
    return k >= c.periodStart && k <= c.periodEnd;
  };
  const sections = new Map(c.projects.map((p) => [p.id, p]));
  const projects = c.projects.map((s) => input.projects.find((p) => p.id === s.id)!);
  const usedForStatus = new Set<string>();
  const shownPhotos = new Set(c.projects.flatMap((p) => p.photos.map((ph) => ph.id)));

  const projectRows: Cell[][] = [];
  const milestoneRows: Cell[][] = [];
  const updateRows: Cell[][] = [];
  const plannedRows: Cell[][] = [];
  const completedRows: Cell[][] = [];
  const photoRows: Cell[][] = [];
  const correctionRows: Cell[][] = [];

  for (const p of projects) {
    const s = sections.get(p.id)!;
    projectRows.push([p.id, p.name, p.verticalName, p.programName, p.location, dbDateKey(p.startDate), dbDateKey(p.endDate), p.state, p.operationsManagerName,
      s.metrics.milestones, s.metrics.completed, s.metrics.percent ?? "", s.metrics.updatesInPeriod]);
    const ordered = [...p.milestones].sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title));
    for (const m of ordered) {
      const row = s.milestones.find((x) => x.id === m.id);
      const sorted = [...m.updates].sort((a, b) => a.recordedAt.getTime() - b.recordedAt.getTime());
      const upToCutoff = sorted.filter((u) => u.recordedAt <= at);
      const latest = upToCutoff[upToCutoff.length - 1];
      if (latest && row) usedForStatus.add(latest.id);
      const correctedBy = new Map<string, OpsSourceUpdate[]>();
      for (const u of sorted) if (u.correctsId) correctedBy.set(u.correctsId, [...(correctedBy.get(u.correctsId) ?? []), u]);

      milestoneRows.push([m.id, p.id, p.name, m.title, m.sortOrder, dbDateKey(m.plannedDueDate), localStamp(m.createdAt, tz),
        row ? row.status : "Not in report (created after the end date)", row ? statusLabel(row.status) : "",
        row ? yes(row.overdue) : "", row?.expectedCompletionDate ?? "", row?.completedOn ?? "", latest?.id ?? "", m.plannedActivities.length]);

      m.plannedActivities.forEach((a, i) => plannedRows.push([p.id, p.name, m.id, m.title, i + 1, a, row && row.status !== "COMPLETED" ? "Open" : row ? "Milestone completed" : ""]));

      for (const u of sorted) {
        const after = u.recordedAt > at;
        const supers = (correctedBy.get(u.id) ?? []).filter((x) => x.recordedAt <= at);
        const supersLater = (correctedBy.get(u.id) ?? []).filter((x) => x.recordedAt > at);
        const effect = after ? "Saved after the cutoff: not used" : supers.length ? "Superseded by a correction" : "Effective";
        updateRows.push([
          u.id, p.id, p.name, m.id, m.title, u.status, STATUS_LABELS[u.status], u.note, u.activitiesDone ?? "",
          u.expectedCompletionDate ? dbDateKey(u.expectedCompletionDate) : "", localStamp(u.recordedAt, tz), u.recordedAt.toISOString(),
          u.recordedByName, u.recordedById, yes(u.aiAssisted), u.correctsId ?? "", u.correctionReason ?? "",
          [...supers, ...supersLater].map((x) => x.id).join(", "), yes(!after && inPeriod(u.recordedAt)), yes(usedForStatus.has(u.id)), effect,
          m.photos.filter((ph) => ph.progressUpdateId === u.id).length,
        ]);
        if (!after && inPeriod(u.recordedAt) && u.activitiesDone) {
          completedRows.push([u.id, p.id, p.name, m.id, m.title, localStamp(u.recordedAt, tz), u.activitiesDone, u.recordedByName, effect]);
        }
        if (u.correctsId) {
          const original = m.updates.find((x) => x.id === u.correctsId);
          correctionRows.push([
            u.id, u.correctsId, p.name, m.title,
            original ? STATUS_LABELS[original.status] : "", original?.note ?? "", original ? localStamp(original.recordedAt, tz) : "",
            STATUS_LABELS[u.status], u.note, localStamp(u.recordedAt, tz), u.correctionReason ?? "", u.recordedByName,
            after ? "After the cutoff: not used" : "Used: the correction is the effective entry",
          ]);
        }
      }
      for (const ph of m.photos) {
        const u = m.updates.find((x) => x.id === ph.progressUpdateId);
        photoRows.push([ph.id, ph.progressUpdateId, p.name, m.title, ph.caption, localStamp(ph.uploadedAt, tz), ph.uploadedByName ?? "",
          u ? localStamp(u.recordedAt, tz) : "", yes(ph.consentConfirmed), ph.width ?? "", ph.height ?? "", yes(shownPhotos.has(ph.id)),
          shownPhotos.has(ph.id) ? `photos/${ph.id}.jpg` : ""]);
      }
    }
  }

  const o = c.overview;
  const info: Cell[][] = [
    ["Report reference", c.reference],
    ["Report type", "Internal project progress report (Operations Manager). Not a donor report."],
    ["Prepared by", c.ownerName],
    ["Scope", c.allAssigned ? "All assigned projects" : "Selected projects"],
    ["Projects", c.projects.map((p) => p.name).join("; ")],
    ["Project IDs", c.projects.map((p) => p.id).join(", ")],
    ["Reporting period start", c.periodStart],
    ["Reporting period end", c.periodEnd],
    ["Statuses as of", c.asOf],
    ["Data cutoff (" + tz + ")", localStamp(at, tz)],
    ["Data cutoff (UTC, ISO 8601)", c.dataCutoff],
    ["Generated at (" + tz + ")", localStamp(input.generatedAt, tz)],
    ["Milestones", o.milestones],
    ["Completed milestones", o.completed],
    ["Milestone completion (%)", o.percent ?? ""],
    ["Delayed", o.statusCounts.DELAYED],
    ["At risk", o.statusCounts.AT_RISK],
    ["On track", o.statusCounts.ON_TRACK],
    ["Not started", o.statusCounts.NOT_STARTED],
    ["No update yet", o.statusCounts.NO_UPDATE],
    ["Overdue", o.overdue],
    ["Updates recorded in the period", o.updatesInPeriod],
    ["What this file is", "A copy of the records saved in the Nirmaan CSR Portal that this report was built from. It shows what was recorded; it is not independent verification that the field activity took place."],
    ["How figures are calculated", "A milestone's status is its newest update saved on or before the data cutoff. Completion = completed milestones ÷ all milestones in the report. Overdue = not completed and past the planned due date as of the end date."],
    ["Text values", "Notes, activities and captions are exported exactly as stored, as text. Cells are never formulas."],
    ...c.notes.map((n, i): Cell[] => [`Note ${i + 1}`, n]),
  ];

  const sheets: EvidenceSheet[] = [
    { name: "Report information", columns: ["Field", "Value"], rows: info },
    { name: "Projects", columns: ["Project ID", "Project", "Vertical", "Program", "Location", "Start date", "End date", "State at generation", "Operations Manager", "Milestones in report", "Completed", "Completion (%)", "Updates in period"], rows: projectRows },
    { name: "Milestones", columns: ["Milestone ID", "Project ID", "Project", "Milestone", "Order", "Planned due date", `Created at (${tz})`, "Status as of end date (stored value)", "Status as of end date", "Overdue as of end date", "Expected completion date", "Completed on", "Update ID used for status", "Planned activities"], rows: milestoneRows },
    { name: "Progress updates", columns: ["Update ID", "Project ID", "Project", "Milestone ID", "Milestone", "Status (stored value)", "Status", "Progress note (as recorded)", "Activities done (as recorded)", "Expected completion date", `Recorded at (${tz})`, "Recorded at (UTC, ISO 8601)", "Recorded by", "Recorded by user ID", "AI-assisted", "Corrects update ID", "Correction reason", "Corrected by update ID(s)", "Recorded in reporting period", "Used for status as of end date", "Effective or superseded", "Photos"], rows: updateRows },
    { name: "Planned activities", columns: ["Project ID", "Project", "Milestone ID", "Milestone", "Item", "Planned activity (as stored)", "Milestone state as of end date"], rows: plannedRows },
    { name: "Completed activities", columns: ["Update ID", "Project ID", "Project", "Milestone ID", "Milestone", `Recorded at (${tz})`, "Activities done (as recorded)", "Recorded by", "Effective or superseded"], rows: completedRows },
    { name: "Photo evidence", columns: ["Photo ID", "Update ID", "Project", "Milestone", "Caption (as recorded)", `Uploaded at (${tz})`, "Uploaded by", `Update recorded at (${tz})`, "Consent confirmed", "Width (px)", "Height (px)", "Shown in visual report", "File in report package"], rows: photoRows },
    { name: "Corrections", columns: ["Correction update ID", "Original update ID", "Project", "Milestone", "Original status", "Original note (as recorded)", `Original recorded at (${tz})`, "Corrected status", "Corrected note (as recorded)", `Corrected at (${tz})`, "Correction reason", "Corrected by", "Used in report"], rows: correctionRows },
  ];
  return { v: OPS_REPORT_VERSION, reference: c.reference, sheets };
}
