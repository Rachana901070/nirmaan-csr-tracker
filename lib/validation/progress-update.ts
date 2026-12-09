// Progress update rules (Step 4 validation, Step 9 safeguards E1 and E2).
// The server sets recordedAt and recordedById; anything like that sent by the browser is dropped,
// because z.object() strips keys it doesn't know.
import { z } from "zod";
import { idSchema, optionalDateSchema, optionalText, requiredText, statusSchema } from "./common";

export const progressUpdateSchema = z
  .object({
    // E1: the form makes one ID per submission (crypto.randomUUID()); a repeat with the same ID is ignored.
    requestId: z.uuid({ error: "Missing request ID. Reload the form." }),
    status: statusSchema,
    note: requiredText("A short note", 1000),
    activitiesDone: optionalText("Activities done", 1000), // M3
    expectedCompletionDate: optionalDateSchema,
    // E2: a correction points to the entry it corrects and must say why.
    correctsId: idSchema.optional(),
    correctionReason: optionalText("Correction reason", 500),
    // AI2: the suggestion this form used, if any (outcome is logged; nothing else changes).
    aiRunId: idSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === "DELAYED" && !data.expectedCompletionDate) {
      ctx.addIssue({
        code: "custom",
        path: ["expectedCompletionDate"],
        message: "Add the expected completion date when a milestone is delayed.",
      });
    }
    if (data.correctsId && !data.correctionReason) {
      ctx.addIssue({ code: "custom", path: ["correctionReason"], message: "Say why you are correcting the earlier entry." });
    }
  });

export type ProgressUpdateInput = z.infer<typeof progressUpdateSchema>;

/** AI2: the quick note sent for suggestions. */
// V5: quick note raised from 500 to 1,000 characters for voice notes.
export const suggestRequestSchema = z.object({ quickNote: requiredText("A quick note", 1000) });
export const suggestDiscardSchema = z.object({ runId: idSchema });
