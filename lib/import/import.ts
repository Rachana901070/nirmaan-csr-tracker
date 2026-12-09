// CSV import (S-4): check every row, then import all rows in one transaction or none at all
// (edge case "CSV rows with errors"). Preview and import run the same checks, so what the
// preview shows is what gets saved. Audit rows are written in the same transaction (T12).
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/access";
import { AccessError } from "@/lib/errors";
import { milestoneDateWarning, toDbDate } from "@/lib/validation";
import { CsvFormatError, parseCsv, rowsToObjects, type RowError } from "./csv";
import { TEMPLATES, checkMilestoneRow, checkProjectRow, nameKey, type ImportKind, type MilestoneRow, type ProjectRow } from "./templates";

export type RowWarning = { row: number; message: string };

type ProjectPlan = {
  kind: "projects";
  projects: { row: number; data: ProjectRow["project"]; programId: string; programLabel: string; programName: string; operationsManagerId: string; operationsManagerName: string; donors: { row: number; donorId: string; name: string; reportingFrequency: "MONTHLY" | "QUARTERLY"; nextUpdateDue?: string }[] }[];
};
type MilestonePlan = {
  kind: "milestones";
  milestones: { row: number; projectId: string; projectName: string; title: string; plannedDueDate: string }[];
};

export type ImportCheck = {
  kind: ImportKind;
  totalRows: number;
  fileError: string | null;
  rowErrors: RowError[];
  warnings: RowWarning[];
  plan: ProjectPlan | MilestonePlan | null; // null when anything failed
};

/**
 * Only Partnerships import (decision ms-2): projects with donor links, or milestones for any active project.
 * Operations Managers no longer define milestones, so they can't import them either.
 */
export function importKindFor(user: CurrentUser, requested: unknown = "projects"): ImportKind {
  if (user.role !== "PARTNERSHIPS") throw new AccessError(403, "Only Partnerships can import data.");
  return requested === "milestones" ? "milestones" : "projects";
}

function addError(errors: Map<number, string[]>, row: number, msg: string) {
  errors.set(row, [...(errors.get(row) ?? []), msg]);
}

/** D7: the program used for project rows that leave vertical and program blank (or for older templates). */
export type ImportOptions = { fileProgramId?: string | null };

export async function checkImport(user: CurrentUser, csvText: string, requestedKind: ImportKind = "projects", options: ImportOptions = {}): Promise<ImportCheck> {
  const kind = importKindFor(user, requestedKind);
  const empty = { kind, totalRows: 0, rowErrors: [], warnings: [], plan: null };
  let rows;
  try {
    rows = rowsToObjects(parseCsv(csvText), TEMPLATES[kind].columns, TEMPLATES[kind].legacyColumns);
  } catch (error) {
    if (error instanceof CsvFormatError) return { ...empty, fileError: error.message };
    throw error;
  }
  const errors = new Map<number, string[]>();
  for (const r of rows) if (r.extraCells) addError(errors, r.row, "This row has more cells than the template's columns. Check for a stray comma.");

  const result = kind === "projects" ? await planProjects(rows, errors, options) : await planMilestones(rows, errors);
  if ("fileError" in result && result.fileError) return { ...empty, totalRows: rows.length, fileError: result.fileError };
  const rowErrors = [...errors.entries()].sort((a, b) => a[0] - b[0]).map(([row, messages]) => ({ row, messages }));
  return { kind, totalRows: rows.length, fileError: null, rowErrors, warnings: result.warnings, plan: rowErrors.length ? null : result.plan };
}

async function planProjects(rows: { row: number; values: Record<string, string> }[], errors: Map<number, string[]>, options: ImportOptions) {
  const checked: ProjectRow[] = [];
  for (const r of rows) {
    const c = checkProjectRow(r.row, r.values);
    if ("errors" in c) c.errors.forEach((m) => addError(errors, r.row, m));
    else checked.push(c.ok);
  }
  const [opsUsers, donors, existing, programs] = await Promise.all([
    db.user.findMany({ where: { role: "OPERATIONS_MANAGER" }, select: { id: true, name: true } }),
    db.donor.findMany({ select: { id: true, name: true } }),
    db.project.findMany({ select: { name: true } }),
    db.program.findMany({ include: { vertical: true } }),
  ]);
  // Hierarchy (D7): only non-archived programs can receive new projects. Never guessed from free text.
  const usable = programs.filter((p) => p.archivedAt === null && p.vertical.archivedAt === null);
  const label = (p: (typeof programs)[number]) => `${p.vertical.name} › ${p.name}`;
  let fileProgram: (typeof programs)[number] | undefined;
  if (options.fileProgramId) {
    fileProgram = usable.find((p) => p.id === options.fileProgramId);
    if (!fileProgram) return { fileError: "The program chosen for this file is not in the list, or is archived. Choose another.", warnings: [] as RowWarning[], plan: null };
  }
  const resolveProgram = (r: ProjectRow): (typeof programs)[number] | string => {
    const v = nameKey(r.verticalName), pr = nameKey(r.programName);
    if (!v && !pr) return fileProgram ?? "program: Fill in vertical and program, or choose a program for the whole file above.";
    if (!pr) return "program: Add the program for this vertical.";
    const vertical = v ? programs.find((p) => nameKey(p.vertical.name) === v)?.vertical : undefined;
    if (v && !vertical) return `vertical: "${r.verticalName}" is not a vertical in the app.`;
    const matches = programs.filter((p) => nameKey(p.name) === pr && (!vertical || p.verticalId === vertical.id));
    if (matches.length === 0) {
      return vertical && programs.some((p) => nameKey(p.name) === pr)
        ? `program: "${r.programName}" is not part of ${vertical.name}.`
        : `program: "${r.programName}" is not a program in the app.`;
    }
    if (matches.length > 1) return `program: More than one vertical has "${r.programName}". Fill in the vertical too.`;
    if (!usable.includes(matches[0])) return `program: ${label(matches[0])} is archived. Choose another program.`;
    return matches[0];
  };
  const opsByName = new Map(opsUsers.map((u) => [nameKey(u.name), u]));
  const donorByName = new Map(donors.map((d) => [nameKey(d.name), d]));
  const existingNames = new Set(existing.map((p) => nameKey(p.name)));

  const groups = new Map<string, ProjectPlan["projects"][number]>();
  for (const r of checked) {
    const key = nameKey(r.project.name);
    const ops = opsByName.get(nameKey(r.operationsManagerName));
    if (!ops) addError(errors, r.row, `operations_manager: "${r.operationsManagerName}" is not an Operations Manager in the app.`);
    if (existingNames.has(key)) addError(errors, r.row, `project_name: A project called "${r.project.name}" already exists. Imports only add new projects.`);
    const donor = r.donor ? donorByName.get(nameKey(r.donor.name)) : undefined;
    if (r.donor && !donor) addError(errors, r.row, `donor: "${r.donor.name}" is not a donor in the app. Add the donor first, or fix the spelling.`);

    const program = resolveProgram(r);
    if (typeof program === "string") addError(errors, r.row, program);
    const programId = typeof program === "string" ? "" : program.id;

    let group = groups.get(key);
    if (!group) {
      group = {
        row: r.row, data: r.project, programId,
        programLabel: typeof program === "string" ? "" : label(program), programName: typeof program === "string" ? "" : program.name,
        operationsManagerId: ops?.id ?? "", operationsManagerName: ops?.name ?? r.operationsManagerName, donors: [] };
      groups.set(key, group);
    } else {
      const a = group.data, b = r.project;
      const same = group.programId === programId && a.location === b.location && a.startDate === b.startDate && a.endDate === b.endDate && nameKey(group.operationsManagerName) === nameKey(r.operationsManagerName);
      if (!same) addError(errors, r.row, `Same project_name as row ${group.row} but different project details. Repeat the details exactly to link another donor.`);
      if (!r.donor) addError(errors, r.row, `Repeats the project from row ${group.row} without a donor. Remove this row.`);
    }
    if (r.donor && donor) {
      const dup = group.donors.find((d) => d.donorId === donor.id);
      if (dup) addError(errors, r.row, `donor: ${donor.name} is already linked on row ${dup.row}.`);
      else group.donors.push({ row: r.row, donorId: donor.id, name: donor.name, reportingFrequency: r.donor.reportingFrequency, nextUpdateDue: r.donor.nextUpdateDue });
    }
  }
  return { warnings: [] as RowWarning[], plan: { kind: "projects", projects: [...groups.values()] } as ProjectPlan };
}

async function planMilestones(rows: { row: number; values: Record<string, string> }[], errors: Map<number, string[]>) {
  const checked: MilestoneRow[] = [];
  for (const r of rows) {
    const c = checkMilestoneRow(r.row, r.values);
    if ("errors" in c) c.errors.forEach((m) => addError(errors, r.row, m));
    else checked.push(c.ok);
  }
  // Any project that isn't archived (archived projects are read-only, R1).
  const projects = await db.project.findMany({
    where: { state: { not: "ARCHIVED" } },
    select: { id: true, name: true, startDate: true, endDate: true, milestones: { select: { title: true } } },
  });
  const byName = new Map<string, (typeof projects)[number][]>();
  for (const p of projects) byName.set(nameKey(p.name), [...(byName.get(nameKey(p.name)) ?? []), p]);

  const warnings: RowWarning[] = [];
  const seen = new Map<string, number>(); // projectId|title -> row
  const milestones: MilestonePlan["milestones"] = [];
  for (const r of checked) {
    const matches = byName.get(nameKey(r.projectName)) ?? [];
    if (matches.length === 0) {
      addError(errors, r.row, `project_name: "${r.projectName}" doesn't match a project (archived projects are skipped).`);
      continue;
    }
    if (matches.length > 1) {
      addError(errors, r.row, `project_name: More than one project is called "${r.projectName}". Add these milestones on the project page instead.`);
      continue;
    }
    const p = matches[0];
    const key = `${p.id}|${nameKey(r.title)}`;
    if (p.milestones.some((m) => nameKey(m.title) === nameKey(r.title))) {
      addError(errors, r.row, `milestone_title: "${r.title}" already exists on ${p.name}.`);
    } else if (seen.has(key)) {
      addError(errors, r.row, `milestone_title: Same milestone as row ${seen.get(key)}.`);
    } else {
      seen.set(key, r.row);
      milestones.push({ row: r.row, projectId: p.id, projectName: p.name, title: r.title, plannedDueDate: r.plannedDueDate });
      const warning = milestoneDateWarning(r.plannedDueDate, p);
      if (warning) warnings.push({ row: r.row, message: "Due date is outside the project's start and end dates. It will be imported anyway." });
    }
  }
  return { warnings, plan: { kind: "milestones", milestones } as MilestonePlan };
}

export type ImportResult = { kind: ImportKind; created: { projects?: number; donorLinks?: number; milestones?: number } };

/** Saves a checked plan in one transaction. Throws (and saves nothing) if any write fails. */
export async function saveImport(user: CurrentUser, plan: ProjectPlan | MilestonePlan): Promise<ImportResult> {
  const source = "csv-import";
  if (plan.kind === "projects") {
    return db.$transaction(async (tx) => {
      const created = await tx.project.createManyAndReturn({
        data: plan.projects.map((p) => ({
          name: p.data.name, programId: p.programId, programme: p.programName, location: p.data.location,
          startDate: toDbDate(p.data.startDate), endDate: toDbDate(p.data.endDate), state: p.data.state,
          operationsManagerId: p.operationsManagerId,
        })),
        select: { id: true, name: true },
      });
      const idByName = new Map(created.map((c) => [nameKey(c.name), c.id]));
      const links = plan.projects.flatMap((p) =>
        p.donors.map((d) => ({
          projectId: idByName.get(nameKey(p.data.name))!, donorId: d.donorId, reportingFrequency: d.reportingFrequency,
          nextUpdateDue: d.nextUpdateDue ? toDbDate(d.nextUpdateDue) : null,
        })),
      );
      const createdLinks = links.length ? await tx.projectDonor.createManyAndReturn({ data: links, select: { id: true, projectId: true, donorId: true, reportingFrequency: true, nextUpdateDue: true } }) : [];
      await tx.auditLog.createMany({
        data: [
          ...plan.projects.map((p) => ({
            actorId: user.id, entityType: "Project", entityId: idByName.get(nameKey(p.data.name))!, action: "create",
            after: { name: p.data.name, program: p.programLabel, programId: p.programId, operationsManagerId: p.operationsManagerId, startDate: p.data.startDate, endDate: p.data.endDate, source },
          })),
          ...createdLinks.map((l) => ({
            actorId: user.id, entityType: "ProjectDonor", entityId: l.id, action: "create",
            after: { projectId: l.projectId, donorId: l.donorId, reportingFrequency: l.reportingFrequency, nextUpdateDue: l.nextUpdateDue?.toISOString().slice(0, 10) ?? null, source },
          })),
        ],
      });
      return { kind: "projects" as const, created: { projects: created.length, donorLinks: createdLinks.length } };
    }, { timeout: 20000 });
  }

  return db.$transaction(async (tx) => {
    const projectIds = [...new Set(plan.milestones.map((m) => m.projectId))];
    const lastOrders = await tx.milestone.groupBy({ by: ["projectId"], where: { projectId: { in: projectIds } }, _max: { sortOrder: true } });
    const next = new Map(lastOrders.map((l) => [l.projectId, l._max.sortOrder ?? 0]));
    const data = plan.milestones.map((m) => {
      const order = (next.get(m.projectId) ?? 0) + 1;
      next.set(m.projectId, order);
      return { projectId: m.projectId, title: m.title, plannedDueDate: toDbDate(m.plannedDueDate), sortOrder: order };
    });
    const created = await tx.milestone.createManyAndReturn({ data, select: { id: true, projectId: true, title: true, plannedDueDate: true } });
    await tx.auditLog.createMany({
      data: created.map((m) => ({
        actorId: user.id, entityType: "Milestone", entityId: m.id, action: "create",
        after: { projectId: m.projectId, title: m.title, plannedDueDate: m.plannedDueDate.toISOString().slice(0, 10), source },
      })),
    });
    // Decision ms-5: one alert per project to its Ops Manager, not one per row.
    const projects = await tx.project.findMany({ where: { id: { in: projectIds } }, select: { id: true, name: true, operationsManagerId: true } });
    const stamp = new Date().toISOString();
    await tx.alert.createMany({
      data: projects.map((p) => {
        const n = created.filter((m) => m.projectId === p.id).length;
        return {
          userId: p.operationsManagerId, type: "MILESTONE_CHANGED" as const, entityType: "Project", entityId: p.id,
          message: `Partnerships added ${n} milestone${n === 1 ? "" : "s"} to ${p.name} from a CSV import.`,
          href: "/ops", dedupeKey: `milestone-import:${p.id}:${stamp}`,
        };
      }),
    });
    return { kind: "milestones" as const, created: { milestones: created.length } };
  }, { timeout: 20000 });
}
