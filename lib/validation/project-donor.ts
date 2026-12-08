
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
