// Donor update rules (Step 4): which donor, which reporting period.
import { z } from "zod";
import { dateSchema } from "./common";

export const donorUpdateCreateSchema = z
  .object({
    donorId: z.string({ error: "Pick a donor." }).min(1, { error: "Pick a donor." }),
    periodStart: dateSchema,
    periodEnd: dateSchema,
  })
  .refine((d) => d.periodEnd >= d.periodStart, { path: ["periodEnd"], message: "Period end must be on or after the start." });

export type DonorUpdateCreateInput = z.infer<typeof donorUpdateCreateSchema>;