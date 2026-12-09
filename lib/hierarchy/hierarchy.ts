// Hierarchy reads and checks (verticals plan): Vertical -> Program -> Project -> Milestone.
// A project stores only programId; its vertical always comes through the program (no drift).
import { cache } from "react";
import { db } from "@/lib/db";
import { ValidationError } from "@/lib/validation";

export type ProgramOption = { id: string; name: string; slug: string; verticalId: string; archived: boolean };
export type VerticalOption = { id: string; name: string; slug: string; archived: boolean; programs: ProgramOption[] };

/** The whole tree (8 verticals, ~26 programs), in display order. Cached per request. */
export const getHierarchy = cache(async (): Promise<VerticalOption[]> => {
  const verticals = await db.vertical.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { programs: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }] } },
  });
  return verticals.map((v) => ({
    id: v.id,
    name: v.name,
    slug: v.slug,
    archived: v.archivedAt !== null,
    programs: v.programs.map((p) => ({ id: p.id, name: p.name, slug: p.slug, verticalId: v.id, archived: p.archivedAt !== null || v.archivedAt !== null })),
  }));
});

/** Options for a form: archived entries are hidden unless they are the project's current program. */
export function selectableHierarchy(tree: VerticalOption[], currentProgramId?: string | null): VerticalOption[] {
  return tree
    .map((v) => ({ ...v, programs: v.programs.filter((p) => !p.archived || p.id === currentProgramId) }))
    .filter((v) => v.programs.length > 0);
}

/**
 * Server check for create, edit and import: the program must exist, must not be archived (unless it is
 * already the project's program), and must belong to the chosen vertical when one is given.
 * Returns the program with its vertical, for the audit row and the legacy programme text (D2).
 */
export async function requireValidProgram(programId: string, opts: { verticalId?: string; currentProgramId?: string | null } = {}) {
  const program = await db.program.findUnique({ where: { id: programId }, include: { vertical: true } });
  if (!program) throw new ValidationError({ programId: ["Choose a program from the list."] });
  if (opts.verticalId && program.verticalId !== opts.verticalId) {
    throw new ValidationError({ programId: [`${program.name} is not part of the chosen vertical.`] });
  }
  const archived = program.archivedAt !== null || program.vertical.archivedAt !== null;
  if (archived && program.id !== opts.currentProgramId) {
    throw new ValidationError({ programId: [`${program.name} is archived. Choose another program.`] });
  }
  return program;
}

/** "Education › Foundational Literacy" */
export function hierarchyLabel(p: { name: string; vertical: { name: string } } | null | undefined): string {
  return p ? `${p.vertical.name} › ${p.name}` : "";
}

/**
 * Resolves ?vertical=&program= URL values (slugs) against the tree. Unknown values and a program that
 * belongs to another vertical are dropped and reported, never guessed. A program alone implies its vertical.
 */
export function resolveHierarchyFilter(tree: VerticalOption[], verticalSlug?: string, programSlug?: string) {
  let ignored = false;
  let vertical = verticalSlug ? tree.find((v) => v.slug === verticalSlug) : undefined;
  if (verticalSlug && !vertical) ignored = true;
  let program: ProgramOption | undefined;
  if (programSlug) {
    const pool = vertical ? vertical.programs : tree.flatMap((v) => v.programs);
    const matches = pool.filter((p) => p.slug === programSlug);
    if (matches.length === 1) {
      program = matches[0];
      vertical = vertical ?? tree.find((v) => v.id === program!.verticalId);
    } else ignored = true;
  }
  return { vertical, program, ignored };
}
