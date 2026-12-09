// Verticals and programs backfill (plan step B). Safe to run more than once.
//
//   npx tsx scripts/backfill-hierarchy.ts --template mapping.json   # read-only: list projects into a file to fill in
//   npx tsx scripts/backfill-hierarchy.ts --map mapping.json        # dry run (default): prints what would change
//   npx tsx scripts/backfill-hierarchy.ts --map mapping.json --apply --actor you@nirmaan.org
//   npx tsx scripts/backfill-hierarchy.ts --check                   # read-only: exits 1 while any project is unmapped
//
// What it does:
//   1. Creates any missing vertical or program from lib/hierarchy/master-data.ts (matched by slug; never
//      renames, reorders or un-archives an existing one). Only with --apply.
//   2. Sets programId (the old free-text programme is left untouched) on each project named in the mapping file, keyed by project id or exact project name,
//      with a value "vertical-slug/program-slug" (for example "education/foundational-literacy").
//      Without --map it uses the built-in mapping for the five demo projects only.
//   3. Never overwrites a project that already has a program, unless --force is given.
//   4. Writes everything in one transaction with one audit row per project (action "classify").
//   5. Lists projects that are still unmapped. Decision D3: the release waits until that list is empty.
//
// It runs against whatever DATABASE_URL points at, and prints the host first.
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
config({ quiet: true });

import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { db } from "../lib/db";
import { slugify, upsertMasterData, VERTICALS } from "../lib/hierarchy/master-data";

const { values } = parseArgs({
  options: {
    map: { type: "string" },
    template: { type: "string" },
    apply: { type: "boolean", default: false },
    force: { type: "boolean", default: false },
    actor: { type: "string" },
    check: { type: "boolean", default: false },
  },
});

/** The five fictional demo projects (agreed in the plan, section 5). Matched by exact name. */
const DEMO_MAPPING: Record<string, string> = {
  "Digital Skills Lab, Pune": "skill-development/digital-skills",
  "School WASH Upgrade, Nashik": "water-and-sanitation/school-wash",
  "Women's Tailoring Cooperative, Hubballi": "women-empowerment/entrepreneurship",
  "Primary Health Outreach, Sangli": "healthcare/community-health",
  "Library and Reading Programme, Satara": "education/foundational-literacy",
};

type Row = { id: string; name: string; programme: string; programId: string | null };

async function main() {
  const host = (process.env.DATABASE_URL ?? "").replace(/^.*@/, "").replace(/[/?].*$/, "");
  console.log(`Database host: ${host || "(not set)"}`);
  if (!values.check && !values.template) console.log(values.apply ? "Mode: APPLY (writes in one transaction)\n" : "Mode: dry run (nothing is written)\n");

  // Raw SQL so this works while programId is still nullable (between migrations A and C).
  const projects = await db.$queryRaw<Row[]>`SELECT "id", "name", "programme", "programId" FROM "Project" ORDER BY "name"`;

  if (values.check) {
    // Pre-check for migration 20261209170000 (D3): read-only, exits 1 while any project has no program.
    const left = projects.filter((p) => !p.programId);
    if (left.length === 0) console.log(`All ${projects.length} projects have a program. Safe to run the required-program migration.`);
    else {
      console.log(`${left.length} project(s) still have no program. Do not run the required-program migration yet:`);
      for (const u of left) console.log(`  - ${u.name} (programme: ${u.programme}) [${u.id}]`);
      process.exitCode = 1;
    }
    return;
  }

  if (values.template) {
    const known = new Set(VERTICALS.flatMap((v) => v.programs.map((p) => `${slugify(v.name)}/${slugify(p)}`)));
    const out = {
      _help: "Fill each value with one of _programs, then run with --map this-file. Keys are project ids; names are in _names.",
      _programs: [...known],
      _names: Object.fromEntries(projects.map((p) => [p.id, `${p.name} (programme: ${p.programme})`])),
      mapping: Object.fromEntries(projects.map((p) => [p.id, DEMO_MAPPING[p.name] ?? ""])),
    };
    writeFileSync(values.template, JSON.stringify(out, null, 2) + "\n");
    console.log(`Wrote ${projects.length} projects to ${values.template}. Nothing in the database was changed.`);
    return;
  }

  let mapping: Record<string, string> = DEMO_MAPPING;
  if (values.map) {
    const parsed = JSON.parse(readFileSync(values.map, "utf8"));
    mapping = (parsed.mapping ?? parsed) as Record<string, string>;
  }

  // Which programs exist (or will exist) by "vertical/program" slug.
  const existing = await db.program.findMany({ select: { id: true, slug: true, vertical: { select: { slug: true, name: true } }, name: true } });
  const bySlug = new Map(existing.map((p) => [`${p.vertical.slug}/${p.slug}`, { id: p.id, label: `${p.vertical.name} › ${p.name}` }]));
  for (const v of VERTICALS) for (const p of v.programs) {
    const key = `${slugify(v.name)}/${slugify(p)}`;
    if (!bySlug.has(key)) bySlug.set(key, { id: "(new)", label: `${v.name} › ${p}` });
  }

  const plan: { project: Row; key: string; label: string }[] = [];
  const problems: string[] = [];
  const skipped: Row[] = [];
  const seenKeys = new Set<string>();
  for (const project of projects) {
    const key = (mapping[project.id] ?? mapping[project.name] ?? "").trim();
    if (mapping[project.id] !== undefined) seenKeys.add(project.id);
    if (mapping[project.name] !== undefined) seenKeys.add(project.name);
    if (!key) continue;
    const target = bySlug.get(key);
    if (!target) { problems.push(`${project.name}: "${key}" is not a known vertical/program`); continue; }
    if (project.programId && !values.force) { skipped.push(project); continue; }
    plan.push({ project, key, label: target.label });
  }
  for (const k of Object.keys(mapping)) if (!k.startsWith("_") && !seenKeys.has(k)) problems.push(`Mapping key "${k}" matches no project`);

  console.log("Will classify:");
  if (plan.length === 0) console.log("  (none)");
  for (const p of plan) console.log(`  ${p.project.name.padEnd(45)} → ${p.label}`);
  if (skipped.length) console.log(`\nAlready classified, left alone (use --force to change): ${skipped.map((s) => s.name).join("; ")}`);
  if (problems.length) {
    console.log("\nProblems (fix the mapping file; nothing is written while any exist):");
    for (const p of problems) console.log(`  - ${p}`);
  }

  const mappedIds = new Set([...plan.map((p) => p.project.id), ...projects.filter((p) => p.programId).map((p) => p.id)]);
  const unmapped = projects.filter((p) => !mappedIds.has(p.id));
  console.log(`\nStill unmapped after this run: ${unmapped.length}`);
  for (const u of unmapped) console.log(`  - ${u.name} (programme: ${u.programme}) [${u.id}]`);

  if (!values.apply) { console.log("\nDry run only. Re-run with --apply to write."); return; }
  if (problems.length) { process.exitCode = 1; console.log("\nNot applied because of the problems above."); return; }

  let actorId: string | null = null;
  if (values.actor) {
    const actor = await db.user.findUnique({ where: { email: values.actor.toLowerCase() }, select: { id: true } });
    if (!actor) throw new Error(`No user with email ${values.actor}`);
    actorId = actor.id;
  }

  await db.$transaction(async (tx) => {
    const ids = await upsertMasterData(tx);
    for (const p of plan) {
      const programId = ids.get(p.key) ?? bySlug.get(p.key)!.id;
      // The legacy programme text is left exactly as it was (D2: hidden, kept until a later migration drops it).
      await tx.$executeRaw`UPDATE "Project" SET "programId" = ${programId}, "updatedAt" = NOW() WHERE "id" = ${p.project.id}`;
      await tx.auditLog.create({
        data: {
          actorId,
          entityType: "Project",
          entityId: p.project.id,
          action: "classify",
          before: { programId: p.project.programId },
          after: { programId, program: p.label },
        },
      });
    }
    // Master data is ~33 upserts one after another; over a remote connection that outlasts Prisma's default 5 s.
  }, { maxWait: 10_000, timeout: 120_000 });
  console.log(`\nApplied: ${plan.length} project(s) classified.`);
  if (unmapped.length) console.log("Some projects are still unmapped. Map them before running migration 20261209170000 (D3).");
  else console.log("Every project now has a program. You can run the required-program migration next.");
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => db.$disconnect());
