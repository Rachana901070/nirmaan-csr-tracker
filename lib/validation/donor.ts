// Donor rules (R2): Partnerships adds donors. Contact email is Partnerships-only (Step 9).
import { z } from "zod";
import { requiredText } from "./common";

export const donorCreateSchema = z.object({
  name: requiredText("Donor name", 200),
  contactPerson: requiredText("Contact person", 120),
  contactEmail: z.string({ error: "Contact email is required." }).trim().pipe(z.email({ error: "Enter a valid email address." })),
});
export type DonorCreateInput = z.infer<typeof donorCreateSchema>;
