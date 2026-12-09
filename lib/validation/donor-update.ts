// Donor update rules (Step 4): which donor, which reporting period.
import { z } from "zod";
import { dateSchema, idSchema, requiredText } from "./common";

export const donorUpdateCreateSchema = z
  .object({
    donorId: z.string({ error: "Pick a donor." }).min(1, { error: "Pick a donor." }),
    periodStart: dateSchema,
    periodEnd: dateSchema,
    // Project scope (Partnerships refinements, R1). Leaving both out means "All linked projects", as before.
    allLinked: z.boolean().default(true),
    projectIds: z.array(idSchema).max(500, { error: "Too many projects." }).default([]),
  })
  .refine((d) => d.allLinked || d.projectIds.length > 0, { path: ["projectIds"], message: "Choose at least one project, or All linked projects." })
  .refine((d) => d.periodEnd >= d.periodStart, { path: ["periodEnd"], message: "Period end must be on or after the start." });

export type DonorUpdateCreateInput = z.infer<typeof donorUpdateCreateSchema>;

// Every change sends the version the screen was showing; an out-of-date screen is refused (Step 9, TC14).
export const versionSchema = z.object({ version: z.coerce.number().int().min(1) });

export const donorUpdateEditSchema = versionSchema.extend({
  title: requiredText("Title", 300),
  body: requiredText("The update text", 20000),
});

export const markSentSchema = versionSchema.extend({
  sentTo: z.email({ error: "Enter the email address it was sent to." }),
});

export type DonorUpdateEditInput = z.infer<typeof donorUpdateEditSchema>;

// Edit wording on a visual report (R7): only the title, the introduction, each project's narrative and the chosen photos.
// Figures, statuses, tables and dates are not in this schema, so they can't be sent at all.
export const donorReportEditSchema = versionSchema.extend({
  title: requiredText("Title", 300),
  intro: requiredText("The introduction", 3000),
  narratives: z.record(idSchema, requiredText("The project narrative", 3000)),
  photos: z.record(idSchema, z.array(idSchema).max(4, { error: "Choose up to 4 photos per project." })).default({}),
});
export type DonorReportEditInput = z.infer<typeof donorReportEditSchema>;
export type MarkSentInput = z.infer<typeof markSentSchema>;

/** AI1: use or discard one AI draft. */
export const aiDraftUseSchema = versionSchema.extend({ runId: idSchema });
export const aiDraftDiscardSchema = z.object({ runId: idSchema });
