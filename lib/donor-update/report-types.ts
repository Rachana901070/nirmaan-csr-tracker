// The structured visual donor report (Partnerships refinements, R1). Stored in DonorUpdate.content as JSON and frozen
// when built, so an approved report never changes when project data changes later. Safe in browser and server code.
// Every figure is calculated from recorded entries (never typed, never from the AI). Dates are "YYYY-MM-DD" keys.
// Only `intro`, each project's `narrative` and the chosen `photos` can change after a build (Edit wording, R7).
import type { MilestoneStatus } from "@/generated/prisma/enums";

export const REPORT_VERSION = 1;
export const MAX_PHOTOS_PER_PROJECT = 4; // R2
export const MAX_NARRATIVE_CHARS = 3000;

export type StatusKey = MilestoneStatus | "NO_UPDATE";
export const STATUS_ORDER: StatusKey[] = ["COMPLETED", "ON_TRACK", "AT_RISK", "DELAYED", "NOT_STARTED", "NO_UPDATE"];
export type StatusCounts = Record<StatusKey, number>;

export type Metrics = {
  milestones: number;
  completed: number;
  /** Rounded whole percent, or null when there are no milestones. */
  percent: number | null;
  /** Delayed, at risk, or past the planned due date and not completed (as of the period end, R4). */
  needAttention: number;
  statusCounts: StatusCounts;
  /** Progress updates recorded inside the reporting period. */
  updatesInPeriod: number;
};

export type ReportMilestone = {
  id: string;
  title: string;
  status: StatusKey;
  plannedDueDate: string;
  expectedCompletionDate: string | null;
  /** Date of the update that marked it Completed (only when status is COMPLETED). */
  completedOn: string | null;
  /** Date of the latest update up to the period end. */
  lastUpdated: string | null;
  note: string | null;
  overdue: boolean;
};

export type PeriodEntry = {
  /** ProgressUpdate id (a source of this report). */
  id: string;
  milestoneTitle: string;
  recordedOn: string;
  status: MilestoneStatus;
  note: string;
  activitiesDone: string | null;
  isCorrection: boolean;
};

export type RiskItem = {
  milestoneTitle: string;
  status: StatusKey;
  overdue: boolean;
  plannedDueDate: string;
  expectedCompletionDate: string | null;
  /** The recorded note on the latest update: the reason given by the Operations Manager. */
  reason: string | null;
};

export type NextStep = {
  milestoneTitle: string;
  date: string;
  dateKind: "due" | "expected";
  plannedActivities: string[];
};

export type ReportPhoto = { id: string; caption: string; width: number | null; height: number | null; recordedOn: string };

export type ProjectSection = {
  id: string;
  /** Short key used by the AI fact sheet ("P1", "P2", …). */
  key: string;
  name: string;
  vertical: string;
  program: string;
  location: string;
  startDate: string;
  endDate: string;
  metrics: Metrics;
  milestones: ReportMilestone[];
  period: PeriodEntry[];
  risks: RiskItem[];
  nextSteps: NextStep[];
  narrative: string;
  photos: ReportPhoto[];
};

export type ReportContent = {
  v: typeof REPORT_VERSION;
  donorName: string;
  periodStart: string;
  periodEnd: string;
  /** Statuses are as of this date: the period end, or the build date if the period ends later (R4). */
  asOf: string;
  generatedOn: string;
  allLinked: boolean;
  overview: Metrics & { projects: number };
  intro: string;
  projects: ProjectSection[];
};

/** Narrows the stored JSON. Anything else (including null for older reports) is treated as a text-only report. */
export function asReportContent(value: unknown): ReportContent | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<ReportContent>;
  return v.v === REPORT_VERSION && Array.isArray(v.projects) && typeof v.intro === "string" ? (v as ReportContent) : null;
}
