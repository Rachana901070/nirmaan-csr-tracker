// Shared shapes for the hierarchy (safe in browser and server code).
export type ProgramRef = { name: string; slug: string; vertical: { name: string; slug: string } };

/** Prisma select for a project's program with its vertical. */
export const PROGRAM_SELECT = { select: { name: true, slug: true, vertical: { select: { name: true, slug: true } } } } as const;

export function programLabel(p: ProgramRef | null | undefined): string {
  return p ? `${p.vertical.name} › ${p.name}` : "";
}
