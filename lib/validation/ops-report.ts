// Operations Manager report request (portal refinements, section 9). Which projects and which period; nothing else.
import { z } from "zod";
import { dateSchema, idSchema } from "./common";
import { OPS_MAX_PERIOD_DAYS } from "@/lib/ops-report/types";

const DAY = 86_400_000;

export const opsReportCreateSchema = z
  .object({
    allAssigned: z.boolean().default(false),
    projectIds: z.array(idSchema).max(200, { error: "Too many projects." }).default([]),
    periodStart: dateSchema,
    periodEnd: dateSchema,
  })
  .refine((d) => d.allAssigned || d.projectIds.length > 0, { path: ["projectIds"], message: "Choose at least one project, or All my projects." })
  .refine((d) => d.periodEnd >= d.periodStart, { path: ["periodEnd"], message: "The end date must be on or after the start date." })
  .refine((d) => (Date.parse(d.periodEnd) - Date.parse(d.periodStart)) / DAY < OPS_MAX_PERIOD_DAYS, {
    path: ["periodEnd"],
    message: "A report can cover up to two years. Choose a shorter period.",
  });

export type OpsReportCreateInput = z.infer<typeof opsReportCreateSchema>;
