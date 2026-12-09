// Operations Manager project report (portal refinements, sections 9 to 12; decision O1). Stored in OpsReport.content and
// OpsReport.evidence as JSON, frozen when generated. Safe in browser and server code.
// Every figure is calculated from recorded entries, never typed and never from an AI. Dates are "YYYY-MM-DD" keys.
// This is an internal report: it has no donor, no donor contact details and no approval step.
import type { MilestoneStatus } from "@/generated/prisma/enums";
import type { Metrics, NextStep, PeriodEntry, ReportMilestone, ReportPhoto, RiskItem } from "@/lib/donor-update/report-types";

export const OPS_REPORT_VERSION = 1;
export const OPS_PHOTOS_PER_PROJECT = 4;
/** A report can cover at most this many days (about two years), so one request can't read the whole history. */
export const OPS_MAX_PERIOD_DAYS = 731;

export type OpsMetrics = Metrics & {
  /** Not completed and past the planned due date, as of the report's end date. */
  overdue: number;
};

export type OpsPeriodEntry = PeriodEntry & {
  /** A later correction (saved by the data cutoff) points to this entry. */
  supersededBy: string | null;
  aiAssisted: boolean;
};

export type CompletedActivity = { updateId: string; milestoneTitle: string; recordedOn: string; text: string };
export type Achievement = { updateId: string; milestoneTitle: string; completedOn: string };
export type PlannedGroup = { milestoneTitle: string; items: string[] };

export type OpsProjectSection = {
  id: string;
  key: string;
  name: string;
  vertical: string;
  program: string;
  location: string;
  startDate: string;
  endDate: string;
  /** Project state when the report was generated (current information, not reconstructed history). */
  stateNow: "ACTIVE" | "ON_HOLD" | "COMPLETED" | "ARCHIVED";
  metrics: OpsMetrics;
  milestones: ReportMilestone[];
  /** Updates recorded inside the period, oldest first. */
  period: OpsPeriodEntry[];
  /** Milestones marked Completed by an update recorded inside the period. */
  achievements: Achievement[];
  /** Activities written on updates recorded inside the period, exactly as saved. */
  completedActivities: CompletedActivity[];
  /** Planned activities of milestones not yet completed (as stored at generation). */
  planned: PlannedGroup[];
  risks: RiskItem[];
  nextSteps: NextStep[];
  narrative: string;
  photos: ReportPhoto[];
};

export type OpsReportContent = {
  v: typeof OPS_REPORT_VERSION;
  kind: "ops";
  reference: string;
  ownerName: string;
  periodStart: string;
  periodEnd: string;
  /** Statuses are as of this date: the period end, or the generation date if the period ends later. */
  asOf: string;
  generatedOn: string;
  /** ISO time: only records saved up to this moment are used. */
  dataCutoff: string;
  allAssigned: boolean;
  overview: OpsMetrics & { projects: number };
  intro: string;
  projects: OpsProjectSection[];
  /** What the report can't reconstruct, said plainly. */
  notes: string[];
};

export type Cell = string | number | null;
export type EvidenceSheet = { name: string; columns: string[]; rows: Cell[][] };
export type OpsEvidence = { v: typeof OPS_REPORT_VERSION; reference: string; sheets: EvidenceSheet[] };

export type StatusKeyOps = MilestoneStatus | "NO_UPDATE";

export function asOpsReportContent(value: unknown): OpsReportContent | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<OpsReportContent>;
  return v.v === OPS_REPORT_VERSION && v.kind === "ops" && Array.isArray(v.projects) ? (v as OpsReportContent) : null;
}

export function asOpsEvidence(value: unknown): OpsEvidence | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<OpsEvidence>;
  return v.v === OPS_REPORT_VERSION && Array.isArray(v.sheets) ? (v as OpsEvidence) : null;
}
