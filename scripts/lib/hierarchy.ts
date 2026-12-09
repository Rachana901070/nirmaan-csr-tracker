// For check scripts that create test projects: a program to put them in (D3: every project needs one).
import { db } from "../../lib/db";

export async function programIdBySlug(verticalSlug: string, programSlug: string): Promise<string> {
  const p = await db.program.findFirstOrThrow({ where: { slug: programSlug, vertical: { slug: verticalSlug } }, select: { id: true } });
  return p.id;
}

/** Any usable program. Seeded databases always have one. */
export async function anyProgramId(): Promise<string> {
  const p = await db.program.findFirst({ where: { archivedAt: null }, orderBy: { sortOrder: "asc" }, select: { id: true } });
  if (!p) throw new Error("No programs in the database. Run the seed or scripts/backfill-hierarchy.ts --apply first.");
  return p.id;
}
