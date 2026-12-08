// Donor update rules (Step 4): which donor, which reporting period.
import { z } from "zod";
import { dateSchema, idSchema, requiredText } from "./common";

export const donorUpdateCreateSchema = z
  .object({
    donorId: z.string({ error: "Pick a donor." }).min(1, { error: "Pick a donor." }),
    periodStart: dateSchema,
    periodEnd: dateSchema,
  })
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
export type MarkSentInput = z.infer<typeof markSentSchema>;

/** AI1: use or discard one Gemini draft. */
export const aiDraftUseSchema = versionSchema.extend({ runId: idSchema });
export const aiDraftDiscardSchema = z.object({ runId: idSchema });
