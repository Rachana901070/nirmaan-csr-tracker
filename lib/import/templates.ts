// The two fixed CSV templates (S-4, A3) and their row checks, kept apart by role (A14):
// Partnerships imports projects with donor links; an Operations Manager imports milestones
// for their own projects. Row-level checks here reuse the existing Zod schemas and need no
// database, so they run the same in the check script and on the server.
import { z } from "zod";
import { milestoneCreateSchema, projectCreateSchema, reportingFrequencySchema, optionalDateSchema, fieldErrorsOf } from "@/lib/validation";

export type ImportKind = "projects" | "milestones";

export const TEMPLATES = {
  projects: {
    label: "Projects and donor links",
    fileName: "nirmaan-projects-template.csv",
    columns: ["project_name", "vertical", "program", "location", "start_date", "end_date", "operations_manager", "donor", "reporting_frequency", "next_update_due"],
    /** The template before verticals and programs (D7): still accepted; the program then comes from the file-level choice. */
    legacyColumns: [["project_name", "programme", "location", "start_date", "end_date", "operations_manager", "donor", "reporting_frequency", "next_update_due"]],
    example: [
      ["Solar Lighting for Schools, Kolhapur", "Environment and Sustainability", "Renewable Energy", "Kolhapur, Maharashtra", "2026-11-01", "2027-10-31", "Ananya Rao (demo)", "Brightwater Industries CSR Trust (fictional)", "QUARTERLY", "2027-02-15"],
      ["Solar Lighting for Schools, Kolhapur", "Environment and Sustainability", "Renewable Energy", "Kolhapur, Maharashtra", "2026-11-01", "2027-10-31", "Ananya Rao (demo)", "Kestrel Motors Foundation (fictional)", "MONTHLY", ""],
    ],
    help: [
      "One row per project and donor. To link a second donor, repeat the project's details on a new row.",
      "Leave donor blank to create the project with no donor yet.",
      "operations_manager and donor must match a name already in the app.",
      "vertical and program must match the app's list exactly (case and extra spaces don't matter). Leave both blank to use the program you choose for the whole file.",
      "Files made with the older template (with a programme column) still import: choose a program for the whole file.",
      "Dates as YYYY-MM-DD or DD/MM/YYYY. reporting_frequency is MONTHLY or QUARTERLY (blank means QUARTERLY).",
    ],
  },
  milestones: {
    label: "Milestones for existing projects",
    fileName: "nirmaan-milestones-template.csv",
    columns: ["project_name", "milestone_title", "planned_due_date"],
    legacyColumns: [],
    example: [
      ["Solar Lighting for Schools, Kolhapur", "Site survey of 12 schools complete", "2027-01-15"],
      ["Solar Lighting for Schools, Kolhapur", "Panels installed in first 6 schools", "15/04/2027"],
    ],
    help: [
      "One row per milestone. project_name must match an existing project that isn't archived.",
      "Milestones are added in the order of the rows, after any the project already has.",
      "Dates as YYYY-MM-DD or DD/MM/YYYY. A date outside the project's dates is imported with a warning.",
      "Planned activities aren't part of the import. Add them on each project's Milestones page.",
    ],
  },
} as const;

export function isImportKind(v: unknown): v is ImportKind {
  return v === "projects" || v === "milestones";
}

/** "DD/MM/YYYY" or "DD-MM-YYYY" (how Excel in India often saves dates) -> "YYYY-MM-DD". Anything else is left as is. */
export function normaliseDate(value: string): string {
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(value.trim());
  if (!m) return value.trim();
  return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

function messages(error: z.ZodError, labels: Record<string, string>): string[] {
  const { fieldErrors, formErrors } = fieldErrorsOf(error);
  const out = [...formErrors];
  for (const [field, list] of Object.entries(fieldErrors)) {
    for (const msg of list ?? []) out.push(labels[field] ? `${labels[field]}: ${msg}` : msg);
  }
  return out;
}

// --- Projects -----------------------------------------------------------------------------

export type ProjectRow = {
  row: number;
  project: { name: string; location: string; startDate: string; endDate: string; state: "ACTIVE" };
  /** As typed in the file; matched to the app's list later. Both blank means "use the file's program" (D7). */
  verticalName: string;
  programName: string;
  operationsManagerName: string;
  donor: { name: string; reportingFrequency: "MONTHLY" | "QUARTERLY"; nextUpdateDue?: string } | null;
};

const PROJECT_LABELS: Record<string, string> = {
  name: "project_name", location: "location", startDate: "start_date", endDate: "end_date",
  operationsManagerName: "operations_manager", reportingFrequency: "reporting_frequency", nextUpdateDue: "next_update_due",
};

const donorPartSchema = z.object({
  reportingFrequency: z.preprocess((v) => (v === "" ? "QUARTERLY" : typeof v === "string" ? v.toUpperCase() : v), reportingFrequencySchema),
  nextUpdateDue: optionalDateSchema,
});

export function checkProjectRow(row: number, v: Record<string, string>): { ok: ProjectRow } | { errors: string[] } {
  const errors: string[] = [];
  // operationsManagerId is looked up by name later; a placeholder lets the shared schema run now.
  const p = projectCreateSchema.safeParse({
    name: v.project_name, programId: "lookup", location: v.location,
    startDate: normaliseDate(v.start_date), endDate: normaliseDate(v.end_date), operationsManagerId: "lookup",
  });
  if (!p.success) errors.push(...messages(p.error, PROJECT_LABELS));
  if (!v.operations_manager) errors.push("operations_manager: Assign an Operations Manager.");

  let donor: ProjectRow["donor"] = null;
  if (v.donor) {
    const d = donorPartSchema.safeParse({ reportingFrequency: v.reporting_frequency, nextUpdateDue: normaliseDate(v.next_update_due) });
    if (!d.success) errors.push(...messages(d.error, PROJECT_LABELS));
    else donor = { name: v.donor, ...d.data };
  } else if (v.reporting_frequency || v.next_update_due) {
    errors.push("donor: Add the donor's name, or clear reporting_frequency and next_update_due.");
  }
  if (errors.length || !p.success) return { errors };
  const { name, location, startDate, endDate } = p.data;
  return {
    ok: {
      row, project: { name, location, startDate, endDate, state: "ACTIVE" },
      verticalName: v.vertical ?? "", programName: v.program ?? "", operationsManagerName: v.operations_manager, donor,
    },
  };
}

// --- Milestones ---------------------------------------------------------------------------

export type MilestoneRow = { row: number; projectName: string; title: string; plannedDueDate: string };

export function checkMilestoneRow(row: number, v: Record<string, string>): { ok: MilestoneRow } | { errors: string[] } {
  const errors: string[] = [];
  if (!v.project_name) errors.push("project_name: Project name is required.");
  const m = milestoneCreateSchema.safeParse({ title: v.milestone_title, plannedDueDate: normaliseDate(v.planned_due_date) });
  if (!m.success) errors.push(...messages(m.error, { title: "milestone_title", plannedDueDate: "planned_due_date" }));
  if (errors.length || !m.success) return { errors };
  return { ok: { row, projectName: v.project_name, title: m.data.title, plannedDueDate: m.data.plannedDueDate } };
}

/** Same name ignoring case and extra spaces: how rows are matched to people, donors and projects. */
export function nameKey(s: string): string {
  return s.trim().replace(/\s+/g, " ").toLowerCase();
}
