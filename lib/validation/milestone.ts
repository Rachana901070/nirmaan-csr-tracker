// Milestone rules (Step 4): title and planned due date required.
// A due date outside the project dates is allowed but warned, not refused.
// Planned activities (decision ms-8): at most 20 short lines; blank lines are dropped, never saved.
import { z } from "zod";
import { dateSchema, requiredText } from "./common";

export const MAX_PLANNED_ACTIVITIES = 20;
export const MAX_ACTIVITY_CHARS = 200;

export const plannedActivitiesSchema = z.preprocess(
  (v) => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x.trim() : x)).filter((x) => x !== "") : v),
  z
    .array(
      z
        .string({ error: "Each activity must be text." })
        .min(2, { error: "Each activity needs at least 2 characters." })
        .max(MAX_ACTIVITY_CHARS, { error: `Each activity must be ${MAX_ACTIVITY_CHARS} characters or fewer.` }),
      { error: "Planned activities must be a list." },
    )
    .max(MAX_PLANNED_ACTIVITIES, { error: `Add at most ${MAX_PLANNED_ACTIVITIES} planned activities.` }),
);

export const milestoneCreateSchema = z.object({
  title: requiredText("Title", 200),
  plannedDueDate: dateSchema,
  plannedActivities: plannedActivitiesSchema.optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
});

// PATCH: any subset of the fields, but at least one.
export const milestoneUpdateSchema = milestoneCreateSchema
  .partial()
  .refine((d) => Object.values(d).some((v) => v !== undefined), { message: "Nothing to change." });

export type MilestoneCreateInput = z.infer<typeof milestoneCreateSchema>;
export type MilestoneUpdateInput = z.infer<typeof milestoneUpdateSchema>;

/** Returns a warning when the due date falls outside the project dates, otherwise null. */
export function milestoneDateWarning(
  plannedDueDate: string,
  project: { startDate: Date; endDate: Date },
): string | null {
  const due = new Date(`${plannedDueDate}T00:00:00.000Z`);
  if (due < project.startDate || due > project.endDate) {
    return "This due date is outside the project's start and end dates. Saved anyway; check it is right.";
  }
  return null;
}
