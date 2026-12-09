// Verticals and programs master data (decision D1: seeded now, managed from a Partnerships page later).
// Order here is the display order. Slugs are stable identifiers used in URLs and CSV matching:
// renaming a vertical or program later keeps its slug, so links and filters keep working.

import type { Prisma } from "@/generated/prisma/client";

export const VERTICALS: readonly { name: string; programs: readonly string[] }[] = [
  { name: "Education", programs: ["School Infrastructure", "Digital Learning", "Foundational Literacy", "Scholarships"] },
  { name: "Healthcare", programs: ["Preventive Healthcare", "Community Health", "Maternal and Child Health"] },
  { name: "Skill Development", programs: ["Youth Employability", "Vocational Training", "Digital Skills"] },
  { name: "Women Empowerment", programs: ["Entrepreneurship", "Financial Literacy", "Self-Help Groups"] },
  { name: "Environment and Sustainability", programs: ["Afforestation", "Waste Management", "Renewable Energy"] },
  { name: "Water and Sanitation", programs: ["School WASH", "Clean Drinking Water", "Community Sanitation"] },
  { name: "Rural Development", programs: ["Village Infrastructure", "Rural Livelihoods", "Community Development"] },
  { name: "Disability and Inclusion", programs: ["Accessible Education", "Assistive Technology", "Inclusive Employment"] },
];

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

type Tx = Pick<Prisma.TransactionClient, "vertical" | "program">;

/**
 * Creates any missing vertical or program, matched by slug. Idempotent: existing rows keep their
 * names, order and archived state, so running it again never undoes a rename or archive.
 * Returns program ids keyed by "vertical-slug/program-slug".
 */
export async function upsertMasterData(tx: Tx): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const [vi, v] of VERTICALS.entries()) {
    const vslug = slugify(v.name);
    const vertical = await tx.vertical.upsert({ where: { slug: vslug }, update: {}, create: { name: v.name, slug: vslug, sortOrder: vi } });
    for (const [pi, p] of v.programs.entries()) {
      const pslug = slugify(p);
      const program = await tx.program.upsert({
        where: { verticalId_slug: { verticalId: vertical.id, slug: pslug } },
        update: {},
        create: { verticalId: vertical.id, name: p, slug: pslug, sortOrder: pi },
      });
      ids.set(`${vslug}/${pslug}`, program.id);
    }
  }
  return ids;
}
