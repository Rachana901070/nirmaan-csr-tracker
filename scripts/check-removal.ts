// Checks delete, archive, unlink, discard and add donor (R1 to R4). Run: npm run check:removal
// Part 1 calls the server code directly. Part 2 calls the real API as each role, to prove the server
// enforces permissions (start the app first: npm run dev; set CHECK_BASE_URL if not http://localhost:3000).
// Everything this script creates is removed at the end.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { db } from "../lib/db";
import { anyProgramId } from "./lib/hierarchy";
import { ConflictError } from "../lib/errors";
import { createProject, addMilestone, linkDonor } from "../lib/setup/setup";
import { createDonor, deleteMilestone, deleteProject, discardDonorUpdate, unlinkDonor, updateProject } from "../lib/setup/removal";
import { generateDonorUpdate } from "../lib/donor-update/generate";
import { getMilestoneStatuses } from "../lib/status";
import { checkImport } from "../lib/import/import";
import { sessionCookie } from "./lib/session";

let failed = 0;
const expect = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
async function refuses(fn: () => Promise<unknown>, pattern: RegExp) {
  try {
    await fn();
    return false;
  } catch (e) {
    return e instanceof ConflictError && pattern.test(e.message);
  }
}

const TAG = "Removal check";
const created = { projects: [] as string[], donors: [] as string[], donorUpdates: [] as string[] };
const startedAt = new Date();

async function main() {
  const pa = await db.user.findFirstOrThrow({ where: { role: "PARTNERSHIPS" } });
  const ops = await db.user.findFirstOrThrow({ where: { name: "Ananya Rao (demo)" } });
  const otherOps = await db.user.findFirstOrThrow({ where: { name: "Vikram Iyer (demo)" } });
  const viewer = await db.user.findFirstOrThrow({ where: { role: "VIEWER" } });
  const brightwater = await db.donor.findFirstOrThrow({ where: { name: { startsWith: "Brightwater" } } });

  try {
    // --- R1: project delete while empty ---------------------------------------------------
    const p1 = await createProject(pa, { name: `${TAG} empty project`, programId: await anyProgramId(), location: "Test", startDate: "2027-01-01", endDate: "2027-12-31", operationsManagerId: ops.id, state: "ACTIVE" });
    created.projects.push(p1.id);
    const { milestone: m1 } = await addMilestone(pa, p1.id, { title: "Empty milestone", plannedDueDate: "2027-03-01" });
    await linkDonor(pa, p1.id, { donorId: brightwater.id, reportingFrequency: "QUARTERLY" });
    const del = await deleteProject(pa, p1.id);
    expect("Empty project is deleted with its milestone and link", del.milestones === 1 && del.donorLinks === 1 && !(await db.project.findUnique({ where: { id: p1.id } })));
    expect("No orphan milestones or links left", (await db.milestone.count({ where: { id: m1.id } })) === 0 && (await db.projectDonor.count({ where: { projectId: p1.id } })) === 0);
    const audit = await db.auditLog.findFirst({ where: { entityId: p1.id, action: "delete" } });
    expect("Delete writes an audit snapshot (name, milestones, links)", !!audit && JSON.stringify(audit.before).includes("Empty milestone"));

    // --- R1: project with history can't be deleted, can be archived and restored -------------
    const seeded = await db.project.findFirstOrThrow({ where: { name: "Digital Skills Lab, Pune" } });
    const before = await db.progressUpdate.count({ where: { milestone: { projectId: seeded.id } } });
    expect("Project with progress updates is refused, with advice to archive", await refuses(() => deleteProject(pa, seeded.id), /archive it instead/i));
    expect("Refused delete changed nothing", (await db.progressUpdate.count({ where: { milestone: { projectId: seeded.id } } })) === before && !!(await db.project.findUnique({ where: { id: seeded.id } })));

    await updateProject(pa, seeded.id, { state: "ARCHIVED" });
    try {
      const rows = await getMilestoneStatuses({});
      expect("Archived project disappears from status, Ops home and alerts queries", !rows.some((r) => r.project.id === seeded.id));
      const imp = await checkImport(pa, `project_name,milestone_title,planned_due_date\r\n${seeded.name.includes(",") ? `"${seeded.name}"` : seeded.name},New one,2027-01-01`, "milestones");
      expect("CSV milestone import skips archived projects", imp.plan === null && /doesn't match a project/.test(imp.rowErrors[0]?.messages[0] ?? ""));
      expect("Archive is audited as 'archive'", !!(await db.auditLog.findFirst({ where: { entityId: seeded.id, action: "archive" } })));
    } finally {
      await updateProject(pa, seeded.id, { state: "ACTIVE" });
    }
    expect("Restore brings it back and is audited", (await getMilestoneStatuses({})).some((r) => r.project.id === seeded.id) && !!(await db.auditLog.findFirst({ where: { entityId: seeded.id, action: "restore" } })));

    // --- R1: milestone delete ------------------------------------------------------------
    const own = await db.project.findFirstOrThrow({ where: { operationsManagerId: ops.id, state: "ACTIVE" } });
    const { milestone: m2 } = await addMilestone(pa, own.id, { title: `${TAG} milestone`, plannedDueDate: "2027-02-01" });
    await deleteMilestone(pa, m2.id);
    expect("Milestone with no updates is deleted and audited", !(await db.milestone.findUnique({ where: { id: m2.id } })) && !!(await db.auditLog.findFirst({ where: { entityId: m2.id, action: "delete" } })));
    const used = await db.milestone.findFirstOrThrow({ where: { progressUpdates: { some: {} } } });
    expect("Milestone with updates is refused, with advice to edit", await refuses(() => deleteMilestone(pa, used.id), /edit its title/i));

    // --- R3: unlink blocked while an unsent donor update includes the project ---------------
    const link = await db.projectDonor.findFirstOrThrow({ where: { project: { state: "ACTIVE", milestones: { some: { progressUpdates: { some: {} } } } } }, include: { donor: true, project: true } });
    const draft = await generateDonorUpdate(pa, { donorId: link.donorId, periodStart: "2026-01-01", periodEnd: "2026-12-31" });
    created.donorUpdates.push(draft.id);
    const includes = await db.donorUpdateSource.count({ where: { donorUpdateId: draft.id, progressUpdate: { milestone: { projectId: link.projectId } } } });
    expect("Test draft includes the project", includes > 0, `${includes} sources`);
    expect("Unlink is refused while that draft is unsent, naming it", await refuses(() => unlinkDonor(pa, link.projectId, link.donorId), /hasn't been sent/));
    expect("Refused unlink kept the link", !!(await db.projectDonor.findUnique({ where: { id: link.id } })));

    // --- R4: discard draft; approved and sent are kept ---------------------------------------
    await discardDonorUpdate(pa, draft.id);
    expect("Draft is discarded and audited with its text", !(await db.donorUpdate.findUnique({ where: { id: draft.id } })) && !!(await db.auditLog.findFirst({ where: { entityId: draft.id, action: "discard" } })));
    const sent = await db.donorUpdate.findFirst({ where: { status: "SENT" } });
    if (sent) expect("A sent donor update can't be discarded", await refuses(() => discardDonorUpdate(pa, sent.id), /kept as a record/));
    const sourcesStill = await db.progressUpdate.count({ where: { milestone: { projectId: link.projectId } } });
    expect("Discarding left the progress updates alone", sourcesStill > 0);

    // --- R3: unlink allowed once nothing open includes it (on a test project) -----------------
    const p2 = await createProject(pa, { name: `${TAG} link project`, programId: await anyProgramId(), location: "Test", startDate: "2027-01-01", endDate: "2027-12-31", operationsManagerId: ops.id, state: "ACTIVE" });
    created.projects.push(p2.id);
    await linkDonor(pa, p2.id, { donorId: brightwater.id, reportingFrequency: "MONTHLY" });
    await unlinkDonor(pa, p2.id, brightwater.id);
    expect("Unlink works when no unsent update includes the project", (await db.projectDonor.count({ where: { projectId: p2.id } })) === 0);

    // --- R2: add donor ------------------------------------------------------------------
    const donor = await createDonor(pa, { name: `${TAG} Foundation`, contactPerson: "Test Person", contactEmail: "test@example.com" });
    created.donors.push(donor.id);
    const dupDonor = await createDonor(pa, { name: `${TAG.toUpperCase()} FOUNDATION`, contactPerson: "X", contactEmail: "x@example.com" }).then(() => false).catch(() => true);
    expect("Donor added; same name again is refused", dupDonor);
    const dAudit = await db.auditLog.findFirst({ where: { entityId: donor.id } });
    expect("Donor audit row has no contact email", !!dAudit && !JSON.stringify(dAudit.after).includes("@"));

    // --- Part 2: the server enforces roles (real API) ------------------------------------------
    const base = process.env.CHECK_BASE_URL ?? "http://localhost:3000";
    const up = await fetch(`${base}/api/health`).then((r) => r.ok).catch(() => false);
    if (!up) {
      console.log(`SKIP  API role checks: the app isn't running at ${base}. Start it with npm run dev and run this again.`);
    } else {
      // Task 19b: real sessions, one per person, signed in through the demo login.
      const cookies = new Map<string, string>();
      for (const u of [viewer, ops, otherOps, pa]) cookies.set(u.id, await sessionCookie(base, u.id));
      const call = (userId: string, method: string, path: string, body?: unknown) =>
        fetch(`${base}${path}`, { method, headers: { cookie: cookies.get(userId)!, origin: base, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined }).then((r) => r.status);
      const p3 = await createProject(pa, { name: `${TAG} api project`, programId: await anyProgramId(), location: "Test", startDate: "2027-01-01", endDate: "2027-12-31", operationsManagerId: ops.id, state: "ACTIVE" });
      created.projects.push(p3.id);
      const { milestone: m3 } = await addMilestone(pa, p3.id, { title: "API milestone", plannedDueDate: "2027-02-01" });
      expect("Viewer can't delete a project (403)", (await call(viewer.id, "DELETE", `/api/projects/${p3.id}`)) === 403);
      expect("Ops Manager can't delete a project (403)", (await call(ops.id, "DELETE", `/api/projects/${p3.id}`)) === 403);
      expect("Ops Manager can't archive a project (403)", (await call(ops.id, "PATCH", `/api/projects/${p3.id}`, { state: "ARCHIVED" })) === 403);
      // Decision A14 change: Partnerships manage milestones; even the assigned Ops Manager gets 403.
      expect("Assigned Ops Manager can't delete a milestone (403)", (await call(ops.id, "DELETE", `/api/milestones/${m3.id}`)) === 403);
      expect("Another Ops Manager can't delete this milestone (403)", (await call(otherOps.id, "DELETE", `/api/milestones/${m3.id}`)) === 403);
      expect("Viewer can't delete a milestone (403)", (await call(viewer.id, "DELETE", `/api/milestones/${m3.id}`)) === 403);
      await updateProject(pa, p3.id, { state: "ARCHIVED" });
      expect("Archived project is read-only: adding a milestone gets 409", (await call(pa.id, "POST", `/api/projects/${p3.id}/milestones`, { title: "Blocked", plannedDueDate: "2027-02-01" })) === 409);
      expect("Archived project is read-only: deleting its milestone gets 409", (await call(pa.id, "DELETE", `/api/milestones/${m3.id}`)) === 409);
      await updateProject(pa, p3.id, { state: "ACTIVE" });
      expect("Ops Manager can't add a donor (403)", (await call(ops.id, "POST", "/api/donors", { name: "X", contactPerson: "Y", contactEmail: "z@example.com" })) === 403);
      expect("Project with updates: API answers 409, not 500", (await call(pa.id, "DELETE", `/api/projects/${seeded.id}`)) === 409);
      expect("Partnerships delete the milestone (200)", (await call(pa.id, "DELETE", `/api/milestones/${m3.id}`)) === 200);
      expect("Partnerships deletes the empty project (200)", (await call(pa.id, "DELETE", `/api/projects/${p3.id}`)) === 200);
    }
  } finally {
    const ids = created.projects;
    const ms = (await db.milestone.findMany({ where: { projectId: { in: ids } }, select: { id: true } })).map((m) => m.id);
    await db.donorUpdate.deleteMany({ where: { id: { in: created.donorUpdates } } });
    await db.alert.deleteMany({ where: { type: "MILESTONE_CHANGED", createdAt: { gte: startedAt }, message: { contains: TAG } } });
    await db.project.deleteMany({ where: { id: { in: ids } } });
    await db.donor.deleteMany({ where: { id: { in: created.donors } } });
    // Only this run's audit rows: by this script's test users, since it started, about records it touched.
    const touched = [...ids, ...ms, ...created.donors, ...created.donorUpdates];
    await db.auditLog.deleteMany({
      where: {
        createdAt: { gte: startedAt },
        OR: [
          { entityId: { in: touched } },
          ...ids.flatMap((id) => [{ after: { path: ["projectId"], equals: id } }, { before: { path: ["projectId"], equals: id } }]),
          { after: { path: ["title"], string_starts_with: TAG } },
          { before: { path: ["title"], string_starts_with: TAG } },
          { entityType: "Project", action: { in: ["archive", "restore"] }, entityId: (await db.project.findFirst({ where: { name: "Digital Skills Lab, Pune" } }))?.id ?? "" },
        ],
      },
    });
  }

  console.log(failed ? `\n${failed} check(s) failed` : "\nAll removal checks passed");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
