
 // Building blocks shared by every schema. Safe in browser and server code.
import { z } from "zod";
import { MilestoneStatus, ProjectState, ReportingFrequency } from "@/generated/prisma/enums";

// A5: the five status values come from the database enum, so they are defined in one place only.
export const statusSchema = z.enum(MilestoneStatus, { error: "Pick a status." });
export const projectStateSchema = z.enum(ProjectState, { error: "Pick a project state." });
export const reportingFrequencySchema = z.enum(ReportingFrequency, { error: "Pick a reporting frequency." });

// Labels shown on screens and in donor updates (placeholder terms until Nirmaan confirms, A5).
export const STATUS_LABELS: Record<MilestoneStatus, string> = {
  NOT_STARTED: "Not started",
  ON_TRACK: "On track",
  AT_RISK: "At risk",
  DELAYED: "Delayed",
  COMPLETED: "Completed",
};

/** A calendar date as sent by <input type="date">: "YYYY-MM-DD". */
export const dateSchema = z.iso.date({ error: "Enter a valid date." });

/** Required text: trimmed, not empty, with a sensible maximum. */
export function requiredText(label: string, max: number) {
  return z
    .string({ error: `${label} is required.` })
    .trim()
    .min(1, { error: `${label} is required.` })
    .max(max, { error: `${label} must be ${max} characters or fewer.` });
}

/** Optional text: empty strings become undefined, so a blank field is simply "not given". */
export function optionalText(label: string, max: number) {
  return z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
    z.string().trim().max(max, { error: `${label} must be ${max} characters or fewer.` }).optional(),
  );
}

/** Optional date: a blank date field becomes undefined. */
export const optionalDateSchema = z.preprocess((v) => (v === "" || v === null ? undefined : v), dateSchema.optional());

/** A database ID (cuid). */
export const idSchema = z.string({ error: "Missing ID." }).min(1, { error: "Missing ID." });

/** "YYYY-MM-DD" -> Date at UTC midnight, for @db.Date columns. */
export function toDbDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export const PROJECT_STATE_LABELS: Record<ProjectState, string> = {
  ACTIVE: "Active",
  ON_HOLD: "On hold",
  COMPLETED: "Completed",
  ARCHIVED: "Archived",
};
