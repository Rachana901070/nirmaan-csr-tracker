// npm run check:hierarchy. Verticals and programs (verticals plan, decisions D1 to D9), against the running app
// (demo mode): master data, project create and edit rules, status and dashboard filters, and URL handling.
// Makes its own test projects and removes them, their audit rows and any archived flags at the end.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { db } from "../lib/db";
import { upsertMasterData, VERTICALS, slugify } from "../lib/hierarchy/master-data";
import { getMilestoneStatuses } from "../lib/status";
import { getDashboard, groupProjects } from "../lib/dashboard";
import { sessionCookie } from "./lib/session";

const base = process.env.CHECK_BASE_URL ?? "http://localhost:3000";
const TAG = `zz-hierarchy-${Date.now()}`;
let failed = 0;
function expect(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok || detail === undefined ? "" : ` (${JSON.stringify(detail)})`}`);
  if (!ok) failed++;
}

async function main() {
  const up = await fetch(`${base}/api/health`).then((r) => r.ok).catch(() => false);
  if (!up) throw new Error(`The app isn't running at ${base}.`);

  // ---- Master data (D1) ----------------------------------------------------------------------
  const expectedPrograms = VERTICALS.reduce((n, v) => n + v.programs.length, 0);
  await upsertMasterData(db);
  await upsertMasterData(db);
  expect("8 verticals after running the master data twice (no duplicates)", (await db.vertical.count()) === 8);
  expect(`${expectedPrograms} programs after running it twice`, (await db.program.count()) === expectedPrograms);
  expect("Slugs are readable", slugify("Environment and Sustainability") === "environment-and-sustainability" && slugify("Self-Help Groups") === "self-help-groups");
  const ordered = await db.vertical.findMany({ orderBy: { sortOrder: "asc" }, select: { name: true } });
  expect("Verticals keep the agreed order", ordered.map((v) => v.name).join("|") === VERTICALS.map((v) => v.name).join("|"));
  const nullPrograms = await db.$queryRaw<{ n: bigint }[]>`SELECT count(*)::bigint AS n FROM "Project" WHERE "programId" IS NULL`;
  expect("Every project has a program (D3)", Number(nullPrograms[0].n) === 0);

  const lit = await db.program.findFirstOrThrow({ where: { slug: "foundational-literacy" }, include: { vertical: true } });
  const wash = await db.program.findFirstOrThrow({ where: { slug: "school-wash" }, include: { vertical: true } });
  const health = await db.vertical.findUniqueOrThrow({ where: { slug: "healthcare" } });

  let restricted = false;
  try { await db.program.delete({ where: { id: lit.id } }); } catch { restricted = true; }
  expect("A program in use can't be deleted (archive instead)", restricted);

  // ---- Create and edit through the API (D3) --------------------------------------------------------
  const [pa, ops] = await Promise.all([
    db.user.findFirstOrThrow({ where: { role: "PARTNERSHIPS" } }),
    db.user.findFirstOrThrow({ where: { role: "OPERATIONS_MANAGER" } }),
  ]);
  const cookies = new Map([[pa.id, await sessionCookie(base, pa.id)], [ops.id, await sessionCookie(base, ops.id)]]);
  const call = async (userId: string, method: string, path: string, body?: unknown) => {
    const r = await fetch(`${base}${path}`, { method, headers: { cookie: cookies.get(userId)!, origin: base, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  const project = (name: string, extra: Record<string, unknown>) => ({
    name, location: "Test", startDate: "2027-01-01", endDate: "2027-12-31", operationsManagerId: ops.id, ...extra,
  });
  const created: string[] = [];
  try {
    const noProgram = await call(pa.id, "POST", "/api/projects", project(`${TAG} a`, {}));
    expect("Create without a program is refused (400)", noProgram.status === 400 && !!noProgram.body.fieldErrors?.programId, noProgram);
    const mismatch = await call(pa.id, "POST", "/api/projects", project(`${TAG} b`, { verticalId: health.id, programId: lit.id }));
    expect("Program from another vertical is refused", mismatch.status === 400 && /not part of/.test(JSON.stringify(mismatch.body)), mismatch);
    const unknown = await call(pa.id, "POST", "/api/projects", project(`${TAG} c`, { programId: "nope" }));
    expect("Unknown program is refused", unknown.status === 400, unknown.status);
    const asOps = await call(ops.id, "POST", "/api/projects", project(`${TAG} d`, { programId: lit.id }));
    expect("An Ops Manager can't create or classify projects (403)", asOps.status === 403, asOps.status);

    const ok = await call(pa.id, "POST", "/api/projects", project(`${TAG} ok`, { verticalId: lit.verticalId, programId: lit.id }));
    expect("Create with a matching vertical and program works", ok.status === 201 || ok.status === 200, ok);
    const id: string = ok.body.project?.id;
    created.push(id);
    const row = await db.project.findUniqueOrThrow({ where: { id } });
    expect("New project stores the program, and the hidden programme text is its name (D2)", row.programId === lit.id && row.programme === "Foundational Literacy");
    const createAudit = await db.auditLog.findFirst({ where: { entityId: id, action: "create" } });
    expect("Create audit names the program", JSON.stringify(createAudit?.after).includes("Education › Foundational Literacy"));

    const move = await call(pa.id, "PATCH", `/api/projects/${id}`, { verticalId: wash.verticalId, programId: wash.id });
    expect("Moving a project to another program works", move.status === 200 && move.body.changed === true, move);
    const moveAudit = await db.auditLog.findFirst({ where: { entityId: id, action: "update" }, orderBy: { createdAt: "desc" } });
    expect("Edit audit shows the old and new program by name", JSON.stringify(moveAudit?.before).includes("Foundational Literacy") && JSON.stringify(moveAudit?.after).includes("School WASH"), moveAudit);
    expect("Editing doesn't overwrite the hidden programme text", (await db.project.findUniqueOrThrow({ where: { id } })).programme === "Foundational Literacy");
    const clear = await call(pa.id, "PATCH", `/api/projects/${id}`, { programId: "" });
    expect("A program can't be cleared (D3)", clear.status === 400, clear.status);

    // Archived program: not for new projects; an existing project may keep it.
    await db.program.update({ where: { id: wash.id }, data: { archivedAt: new Date() } });
    try {
      const archivedNew = await call(pa.id, "POST", "/api/projects", project(`${TAG} e`, { programId: wash.id }));
      expect("An archived program can't be chosen for a new project", archivedNew.status === 400 && /archived/.test(JSON.stringify(archivedNew.body)), archivedNew);
      const keep = await call(pa.id, "PATCH", `/api/projects/${id}`, { programId: wash.id, location: "Test 2" });
      expect("A project can keep its archived program when edited", keep.status === 200, keep);
    } finally {
      await db.program.update({ where: { id: wash.id }, data: { archivedAt: null } });
    }
  } finally {
    if (created.length) {
      await db.auditLog.deleteMany({ where: { entityId: { in: created } } });
      await db.project.deleteMany({ where: { id: { in: created } } });
    }
  }

  // ---- Status and dashboard filters --------------------------------------------------------------
  const all = await getMilestoneStatuses({});
  const edu = await getMilestoneStatuses({ verticalId: lit.verticalId });
  const litRows = await getMilestoneStatuses({ programId: lit.id });
  expect("Status filter by vertical keeps only that vertical", edu.length > 0 && edu.every((r) => r.project.program.vertical.slug === "education") && edu.length < all.length);
  expect("Status filter by program keeps only that program", litRows.length > 0 && litRows.every((r) => r.project.program.slug === "foundational-literacy"));
  const dash = await getDashboard(new Date(), { verticalId: wash.verticalId });
  expect("Dashboard filter by vertical counts only that vertical's projects", dash.current.projects.length > 0 && dash.current.projects.every((p) => p.program.vertical.slug === "water-and-sanitation"));
  const full = await getDashboard();
  const groups = groupProjects(full.current.projects, "vertical");
  expect("By vertical table covers every active project once", groups.reduce((n, g) => n + g.projects, 0) === full.current.projects.length);
  expect("By vertical table adds up to the dashboard's milestone total", groups.reduce((n, g) => n + g.total, 0) === full.current.total);

  // ---- Pages, as Partnerships ------------------------------------------------------------------
  const page = async (path: string) => (await fetch(`${base}${path}`, { headers: { cookie: cookies.get(pa.id)! } })).text();
  const status = await page("/status?vertical=education");
  // Project names also travel in the filter's option list, so look at the accordion headings only.
  const headings = [...status.matchAll(/<h3[^>]*>([^<]+)<\/h3>/g)].map((m) => m[1]);
  expect("Status page filtered by vertical shows only its projects", headings.length > 0 && headings.every((h) => h.startsWith("Library and Reading")), headings);
  expect("Status page says what the summary counts (D5)", status.includes("Showing:") && status.includes("Summary and latest updates count these projects only"));
  const contradictory = await page("/status?vertical=education&program=school-wash");
  expect("A program outside the chosen vertical is ignored, with a note", contradictory.includes("weren&#x27;t recognised") || contradictory.includes("weren't recognised"));
  const empty = await page("/status?vertical=disability-and-inclusion");
  expect("Empty result shows the reset option", empty.includes("No projects match these filters") && empty.includes("Reset filters"));
  const projects = await page("/partnerships/projects?vertical=water-and-sanitation");
  expect("Projects page filters by vertical", projects.includes("School WASH Upgrade") && !projects.includes("Primary Health Outreach"));
  const dashPage = await page("/dashboard");
  expect("Dashboard shows the By vertical table", dashPage.includes("By vertical"));
  const dashVert = await page("/dashboard?vertical=healthcare");
  expect("Dashboard filtered to a vertical breaks down by program", dashVert.includes("Healthcare by program") && dashVert.includes("Showing:"));

  console.log(failed ? `\n${failed} check(s) failed` : "\nAll hierarchy checks passed");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
