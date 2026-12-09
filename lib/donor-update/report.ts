// Builds the visual donor report from recorded entries (Partnerships refinements, R1, R4). Pure functions: same data in,
// same report out, so the check scripts can test them without a database.
//   - Status of each milestone is replayed as of the period end (R4): its newest update recorded on or before that date.
//   - "In this period" lists only updates recorded inside the period, so lifetime progress is never shown as period work.
//   - Each project is its own section; nothing is merged across projects.
//   - Narratives here are the plain, factual fallback. Draft with AI may replace them (R8); the figures never change.
import type { MilestoneStatus } from "@/generated/prisma/enums";
import { config } from "@/lib/config";
import { dbDateKey, formatDate, getFreshness, localDateKey } from "@/lib/freshness";
import { progressPercent } from "@/lib/progress";
import { STATUS_LABELS } from "@/lib/validation/common";
import {
  REPORT_VERSION,
  STATUS_ORDER,
  type Metrics,
  type NextStep,
  type PeriodEntry,
  type ProjectSection,
  type ReportContent,
  type ReportMilestone,
  type ReportPhoto,
  type RiskItem,
  type StatusCounts,
  type StatusKey,
} from "./report-types";

export type SourceUpdate = {
  id: string;
  status: MilestoneStatus;
  note: string;
  activitiesDone: string | null;
  expectedCompletionDate: Date | null;
  recordedAt: Date;
  correctsId: string | null;
};

export type SourceMilestone = {
  id: string;
  title: string;
  sortOrder: number;
  plannedDueDate: Date;
  plannedActivities: string[];
  createdAt: Date;
  updates: SourceUpdate[]; // any order
};

export type SourcePhoto = { id: string; caption: string; width: number | null; height: number | null; consentConfirmed: boolean; recordedAt: Date; projectId: string };

export type SourceProject = {
  id: string;
  name: string;
  verticalName: string;
  programName: string;
  location: string;
  startDate: Date;
  endDate: Date;
  milestones: SourceMilestone[];
};

export type BuildInput = {
  donorName: string;
  periodStart: Date; // @db.Date
  periodEnd: Date; // @db.Date
  allLinked: boolean;
  projects: SourceProject[];
  now?: Date;
};

export type BuildResult = { content: ReportContent; title: string; body: string; sourceIds: string[] };

const DAY_MS = 24 * 60 * 60 * 1000;
const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** The last moment of a calendar day in the app's time zone (for overdue and stale checks as of that day). */
export function endOfLocalDay(key: string, timeZone: string = config.timeZone): Date {
  // Start from UTC end of day, then shift by the zone's offset at that moment (India has no daylight saving,
  // but this stays correct for any zone).
  const guess = new Date(`${key}T23:59:59.999Z`);
  const local = new Date(new Date(guess).toLocaleString("en-US", { timeZone }));
  const utc = new Date(new Date(guess).toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess.getTime() - (local.getTime() - utc.getTime()));
}

export function emptyCounts(): StatusCounts {
  return { COMPLETED: 0, ON_TRACK: 0, AT_RISK: 0, DELAYED: 0, NOT_STARTED: 0, NO_UPDATE: 0 };
}

export function buildReport(input: BuildInput): BuildResult {
  const now = input.now ?? new Date();
  const startKey = dbDateKey(input.periodStart);
  const endKey = dbDateKey(input.periodEnd);
  const todayKey = localDateKey(now);
  const asOf = endKey < todayKey ? endKey : todayKey;
  const at = endKey < todayKey ? endOfLocalDay(endKey) : now;
  const sourceIds = new Set<string>();

  const projects: ProjectSection[] = input.projects.map((p, index) => {
    const milestones: ReportMilestone[] = [];
    const period: PeriodEntry[] = [];
    const risks: RiskItem[] = [];
    const open: { m: SourceMilestone; date: Date; kind: "due" | "expected" }[] = [];

    for (const m of [...p.milestones].sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title))) {
      const known = m.updates.filter((u) => u.recordedAt <= at).sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime());
      const latest = known[0] ?? null;
      if (!latest && m.createdAt > at) continue; // the milestone didn't exist yet at the period end
      if (latest) sourceIds.add(latest.id);

      const f = getFreshness({ plannedDueDate: m.plannedDueDate, latest }, at);
      const status: StatusKey = latest?.status ?? "NO_UPDATE";
      const expected = latest?.expectedCompletionDate && status !== "COMPLETED" ? dbDateKey(latest.expectedCompletionDate) : null;
      milestones.push({
        id: m.id,
        title: m.title,
        status,
        plannedDueDate: dbDateKey(m.plannedDueDate),
        expectedCompletionDate: expected,
        completedOn: status === "COMPLETED" && latest ? localDateKey(latest.recordedAt) : null,
        lastUpdated: latest ? localDateKey(latest.recordedAt) : null,
        note: latest?.note.trim() || null,
        overdue: f.isOverdue,
      });

      for (const u of known) {
        const k = localDateKey(u.recordedAt);
        if (k < startKey || k > endKey) continue;
        sourceIds.add(u.id);
        period.push({
          id: u.id,
          milestoneTitle: m.title,
          recordedOn: k,
          status: u.status,
          note: u.note.trim(),
          activitiesDone: u.activitiesDone?.trim() || null,
          isCorrection: u.correctsId !== null,
        });
      }

      if (status === "DELAYED" || status === "AT_RISK" || f.isOverdue) {
        risks.push({
          milestoneTitle: m.title,
          status,
          overdue: f.isOverdue,
          plannedDueDate: dbDateKey(m.plannedDueDate),
          expectedCompletionDate: expected,
          reason: latest?.note.trim() || null,
        });
      }
      if (status !== "COMPLETED") {
        open.push(expected ? { m, date: latest!.expectedCompletionDate!, kind: "expected" } : { m, date: m.plannedDueDate, kind: "due" });
      }
    }

    period.sort((a, b) => a.recordedOn.localeCompare(b.recordedOn) || a.milestoneTitle.localeCompare(b.milestoneTitle));
    const nextSteps: NextStep[] = open
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .slice(0, 5)
      .map(({ m, date, kind }) => ({ milestoneTitle: m.title, date: dbDateKey(date), dateKind: kind, plannedActivities: m.plannedActivities }));

    const metrics = metricsOf(milestones, period.length);
    const section: ProjectSection = {
      id: p.id,
      key: `P${index + 1}`,
      name: p.name,
      vertical: p.verticalName,
      program: p.programName,
      location: p.location,
      startDate: dbDateKey(p.startDate),
      endDate: dbDateKey(p.endDate),
      metrics,
      milestones,
      period,
      risks,
      nextSteps,
      narrative: "",
      photos: [],
    };
    section.narrative = projectNarrative(section);
    return section;
  });

  const all = projects.flatMap((p) => p.milestones);
  const overview = { ...metricsOf(all, projects.reduce((n, p) => n + p.metrics.updatesInPeriod, 0)), projects: projects.length };
  const content: ReportContent = {
    v: REPORT_VERSION,
    donorName: input.donorName,
    periodStart: startKey,
    periodEnd: endKey,
    asOf,
    generatedOn: todayKey,
    allLinked: input.allLinked,
    overview,
    intro: "",
    projects,
  };
  content.intro = introNarrative(content);
  return {
    content,
    title: reportTitle(input.donorName, startKey, endKey, projects),
    body: reportPlainText(content),
    sourceIds: [...sourceIds].sort(),
  };
}

export function metricsOf(milestones: ReportMilestone[], updatesInPeriod: number): Metrics {
  const statusCounts = emptyCounts();
  for (const m of milestones) statusCounts[m.status]++;
  const completed = statusCounts.COMPLETED;
  return {
    milestones: milestones.length,
    completed,
    percent: progressPercent(completed, milestones.length),
    needAttention: milestones.filter((m) => m.status === "DELAYED" || m.status === "AT_RISK" || m.overdue).length,
    statusCounts,
    updatesInPeriod,
  };
}

const keyDate = (k: string) => formatDate(new Date(`${k}T00:00:00Z`));

export function reportTitle(donorName: string, startKey: string, endKey: string, projects: { name: string }[]): string {
  const scope = projects.length === 1 ? `${projects[0].name}, ` : "";
  return `Progress update for ${donorName}: ${scope}${keyDate(startKey)} to ${keyDate(endKey)}`;
}

/** The factual fallback introduction. Uses only figures shown in the report. */
export function introNarrative(c: ReportContent): string {
  const o = c.overview;
  const covers = c.projects.length === 1 ? `${c.projects[0].name}` : plural(o.projects, "project");
  const parts = [
    `This report covers ${covers} supported by ${c.donorName}, for ${keyDate(c.periodStart)} to ${keyDate(c.periodEnd)}.`,
    o.milestones === 0
      ? "No milestones were set up for this period yet."
      : `As of ${keyDate(c.asOf)}, ${o.completed} of ${plural(o.milestones, "milestone")} ${o.completed === 1 ? "is" : "are"} completed${o.needAttention ? ` and ${o.needAttention} ${o.needAttention === 1 ? "needs" : "need"} attention` : ""}.`,
    `${plural(o.updatesInPeriod, "progress update")} ${o.updatesInPeriod === 1 ? "was" : "were"} recorded during the period.`,
  ];
  return parts.join(" ");
}

/** The factual fallback narrative for one project. */
export function projectNarrative(p: ProjectSection): string {
  const m = p.metrics;
  if (m.milestones === 0) return `No milestones were set up for ${p.name} by the end of this period.`;
  const parts = [`${m.completed} of ${plural(m.milestones, "milestone")} ${m.completed === 1 ? "is" : "are"} completed.`];
  if (m.updatesInPeriod > 0) {
    const last = p.period[p.period.length - 1];
    parts.push(`${plural(m.updatesInPeriod, "update")} ${m.updatesInPeriod === 1 ? "was" : "were"} recorded in this period, the latest on ${keyDate(last.recordedOn)}.`);
  } else {
    parts.push("No progress update was recorded in this period.");
  }
  if (p.risks.length) parts.push(`${plural(p.risks.length, "milestone")} ${p.risks.length === 1 ? "needs" : "need"} attention: ${p.risks.map((r) => r.milestoneTitle).join(", ")}.`);
  const next = p.nextSteps[0];
  if (next) parts.push(`Next: ${next.milestoneTitle}, ${next.dateKind === "expected" ? "expected by" : "due"} ${keyDate(next.date)}.`);
  return parts.join(" ");
}

export const statusLabel = (s: StatusKey) => (s === "NO_UPDATE" ? "No update yet" : STATUS_LABELS[s]);

/**
 * Plain-text version of the report (DonorUpdate.body): used by "Copy text", the audit copy on discard, and anywhere
 * that still reads text. Same "## / ### / - " format as older reports.
 */
export function reportPlainText(c: ReportContent): string {
  const o = c.overview;
  const lines: string[] = ["## Overview", c.intro];
  if (o.milestones) {
    lines.push(
      `- Projects: ${o.projects}. Milestones: ${o.milestones}. Completed: ${o.completed} (${o.percent ?? 0}%). Need attention: ${o.needAttention}.`,
      `- Statuses as of ${keyDate(c.asOf)}: ${STATUS_ORDER.filter((s) => o.statusCounts[s]).map((s) => `${statusLabel(s)} ${o.statusCounts[s]}`).join(", ")}.`,
    );
  }
  for (const p of c.projects) {
    lines.push("", `## ${p.name} (${p.location})`, `${p.vertical} › ${p.program}. Project timeline ${keyDate(p.startDate)} to ${keyDate(p.endDate)}.`, p.narrative);
    lines.push("", "### Milestones");
    for (const m of p.milestones) {
      const date = m.completedOn ? `completed ${keyDate(m.completedOn)}` : m.expectedCompletionDate ? `now expected by ${keyDate(m.expectedCompletionDate)}` : `planned for ${keyDate(m.plannedDueDate)}`;
      lines.push(`- ${m.title}: ${statusLabel(m.status)}${m.overdue ? ", overdue" : ""}, ${date}.${m.note ? ` ${fullStop(m.note)}` : ""}`);
    }
    lines.push("", "### In this period");
    if (p.period.length === 0) lines.push("No progress update was recorded in this period.");
    for (const e of p.period) lines.push(`- ${keyDate(e.recordedOn)}, ${e.milestoneTitle}: ${STATUS_LABELS[e.status]}. ${fullStop(e.note)}${e.activitiesDone ? ` Activities: ${fullStop(e.activitiesDone)}` : ""}`);
    lines.push("", "### Challenges and risks");
    if (p.risks.length === 0) lines.push("None recorded. Every milestone is on track, not yet started or completed.");
    for (const r of p.risks) lines.push(`- ${r.milestoneTitle}: ${statusLabel(r.status)}${r.overdue ? ", overdue" : ""}, planned for ${keyDate(r.plannedDueDate)}${r.expectedCompletionDate ? `, now expected by ${keyDate(r.expectedCompletionDate)}` : ""}.${r.reason ? ` ${fullStop(r.reason)}` : ""}`);
    lines.push("", "### Next steps");
    if (p.nextSteps.length === 0) lines.push("All milestones are completed.");
    for (const n of p.nextSteps) lines.push(`- ${n.milestoneTitle}: ${n.dateKind === "expected" ? "expected by" : "due"} ${keyDate(n.date)}.${n.plannedActivities.length ? ` Planned activities: ${n.plannedActivities.join("; ")}.` : ""}`);
  }
  return lines.join("\n");
}

function fullStop(t: string): string {
  const s = t.trim().replace(/\s+/g, " ");
  return /[.!?]$/.test(s) ? s : `${s}.`;
}

/** Photos a project may offer for this report (R2): consent confirmed, on this project, recorded by the period end. */
export function photoCandidates(photos: SourcePhoto[], projectId: string, at: Date): ReportPhoto[] {
  return photos
    .filter((ph) => ph.projectId === projectId && ph.consentConfirmed && ph.recordedAt <= at)
    .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())
    .map((ph) => ({ id: ph.id, caption: ph.caption, width: ph.width, height: ph.height, recordedOn: localDateKey(ph.recordedAt) }));
}

export { DAY_MS };
