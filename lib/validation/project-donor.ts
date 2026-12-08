
// Project-donor link rules (Step 4, A4). "One link per project and donor pair" is enforced by the
// database's unique index; the API turns that error into a friendly message (Task 13).
import { z } from "zod";
import { idSchema, optionalDateSchema, reportingFrequencySchema } from "./common";

export const projectDonorSchema = z.object({
  donorId: idSchema,
  reportingFrequency: reportingFrequencySchema.default("QUARTERLY"),
  nextUpdateDue: optionalDateSchema,
});

export type ProjectDonorInput = z.infer<typeof projectDonorSchema>;

// PATCH /api/projects/:id/donors/:donorId: change the reporting rhythm of an existing link.
export const projectDonorUpdateSchema = z.object({
  reportingFrequency: reportingFrequencySchema,
  nextUpdateDue: z.preprocess((v) => (v === "" ? null : v), z.iso.date({ error: "Enter a valid date." }).nullable()).optional(),
});
export type ProjectDonorUpdateInput = z.infer<typeof projectDonorUpdateSchema>;
