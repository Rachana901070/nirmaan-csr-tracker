// Project rules (Step 4, A14): created by Partnerships, must have an assigned Operations Manager.
import { z } from "zod";
import { dateSchema, projectStateSchema, requiredText } from "./common";

export const projectCreateSchema = z
  .object({
    name: requiredText("Project name", 200),
    // Hierarchy (D3): a program is required; the vertical is sent too so the server can check they match.
    verticalId: z.string().min(1).optional(),
    programId: z.string({ error: "Choose a program." }).min(1, { error: "Choose a program." }),
    location: requiredText("Location", 200),
    startDate: dateSchema,
    endDate: dateSchema,
    operationsManagerId: z
      .string({ error: "Assign an Operations Manager." })
      .min(1, { error: "Assign an Operations Manager." }),
    state: projectStateSchema.default("ACTIVE"),
  })
  .refine((d) => d.endDate >= d.startDate, { path: ["endDate"], message: "End date must be on or after the start date." });

export type ProjectCreateInput = z.infer<typeof projectCreateSchema>;

// PATCH /api/projects/:id (R1): Partnerships edits details or state. Any subset, but at least one field.
export const projectUpdateSchema = z
  .object({
    name: requiredText("Project name", 200),
    verticalId: z.string().min(1),
    programId: z.string().min(1, { error: "Choose a program." }),
    location: requiredText("Location", 200),
    startDate: dateSchema,
    endDate: dateSchema,
    operationsManagerId: z.string().min(1, { error: "Assign an Operations Manager." }),
    state: projectStateSchema,
  })
  .partial()
  .refine((d) => Object.entries(d).some(([k, v]) => k !== "verticalId" && v !== undefined), { message: "Nothing to change." });

export type ProjectUpdateInput = z.infer<typeof projectUpdateSchema>;
