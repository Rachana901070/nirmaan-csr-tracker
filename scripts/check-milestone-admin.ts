// npm run check:milestone-admin. Milestone ownership change (decisions A14 change, ms-1 to ms-8), against the
// running app (demo mode): Partnerships manage milestones and planned activities; Operations Managers only record
// progress; Leadership reads. Makes its own test project and removes it, its audit rows and alerts at the end.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import { anyProgramId } from "./lib/hierarchy";
import { milestoneCreateSchema, MAX_PLANNED_ACTIVITIES } from "../lib/validation/milestone";
import { getMilestoneStatuses } from "../lib/status";
import { sessionCookie } from "./lib/session";

const base = process.env.CHECK_BASE_URL ?? "http://localhost:3000";
const TAG = `zz-milestone-admin-${Date.now()}`;
let failed = 0;
function expect(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok || detail === undefined ? "" : ` (${JSON.stringify(detail)})`}`);
  if (!ok) failed++;
}

async function main() {
  const up = await fetch(`${base}/api/health`).then((r) => r.ok).catch(() => false);
  if (!up) throw new Error(`The app isn't running at ${base}.`);
  const startedAt = new Date();

  // ---- Validation (ms-8) -------------------------------------------------------------------
  const v = milestoneCreateSchema.safeParse({ title: "T", plannedDueDate: "2027-01-01", plannedActivities: ["  Survey sites  ", "", "   ", "Buy materials"] });
  expect("Blank activity lines are dropped and text is trimmed", v.success && JSON.stringify(v.data.plannedActivities) === '["Survey sites","Buy materials"]', v.success ? v.data : v.error);
  expect(`More than ${MAX_PLANNED_ACTIVITIES} activities are refused`, !milestoneCreateSchema.safeParse({ title: "T", plannedDueDate: "2027-01-01", plannedActivities: Array.from({ length: 21 }, (_, i) => `Step ${i}`) }).success);
  expect("An activity over 200 characters is refused", !milestoneCreateSchema.safeParse({ title: "T", plannedDueDate: "2027-01-01", plannedActivities: ["x".repeat(201)] }).success);
  expect("A one-character activity is refused", !milestoneCreateSchema.safeParse({ title: "T", plannedDueDate: "2027-01-01", plannedActivities: ["x"] }).success);
  expect("Planned activities are optional", milestoneCreateSchema.safeParse({ title: "T", plannedDueDate: "2027-01-01" }).success);

  const pa = await db.user.findFirstOrThrow({ where: { role: "PARTNERSHIPS" } });
  const ops = await db.user.findFirstOrThrow({ where: { name: "Ananya Rao (demo)" } });
  const otherOps = await db.user.findFirstOrThrow({ where: { name: "Vikram Iyer (demo)" } });
  const viewer = await db.user.findFirstOrThrow({ where: { role: "VIEWER" } });
  const project = await db.project.create({
    data: { name: TAG, programme: "Test", programId: await anyProgramId(), location: "Test", startDate: new Date("2026-01-01"), endDate: new Date("2027-12-31"), operationsManagerId: ops.id, state: "ACTIVE" },
  });
  const cookies = new Map<string, string>();
  for (const u of [pa, ops, otherOps, viewer]) cookies.set(u.id, await sessionCookie(base, u.id));
  const call = async (userId: string, method: string, path: string, body?: unknown) => {
    const r = await fetch(`${base}${path}`, { method, headers: { cookie: cookies.get(userId)!, origin: base, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  };
  const alertsFor = (milestoneId: string) => db.alert.findMany({ where: { userId: ops.id, type: "MILESTONE_CHANGED", entityId: milestoneId }, orderBy: { createdAt: "asc" } });

  try {
    // ---- Server-side permissions: managing milestones ---------------------------------------
    const plan = ["Conduct school site assessments", "Procure construction materials", "Conduct final inspection"];
    expect("Assigned Ops Manager can't add a milestone (403)", (await call(ops.id, "POST", `/api/projects/${project.id}/milestones`, { title: "Ops try", plannedDueDate: "2027-02-01" })).status === 403);
    expect("Leadership can't add a milestone (403)", (await call(viewer.id, "POST", `/api/projects/${project.id}/milestones`, { title: "Viewer try", plannedDueDate: "2027-02-01" })).status === 403);
    const created = await call(pa.id, "POST", `/api/projects/${project.id}/milestones`, { title: `${TAG} toilets`, plannedDueDate: "2027-02-01", plannedActivities: plan });
    expect("Partnerships add a milestone with planned activities (201)", created.status === 201, created);
    const mid: string = created.data.milestone.id;
    const saved = await db.milestone.findUniqueOrThrow({ where: { id: mid } });
    expect("Planned activities are saved in order", JSON.stringify(saved.plannedActivities) === JSON.stringify(plan));
    const createAudit = await db.auditLog.findFirst({ where: { entityId: mid, action: "create" } });
    expect("Create is audited with the activities, by Partnerships", createAudit?.actorId === pa.id && JSON.stringify(createAudit.after).includes("Procure construction materials"));
    let alerts = await alertsFor(mid);
    expect("The project's Ops Manager gets one alert linking to the milestone (ms-5)", alerts.length === 1 && alerts[0].href === `/ops/milestones/${mid}` && alerts[0].message.includes("added"));
    expect("Another Ops Manager gets no alert", (await db.alert.count({ where: { userId: otherOps.id, entityId: mid } })) === 0);

    expect("Assigned Ops Manager can't edit the milestone (403)", (await call(ops.id, "PATCH", `/api/milestones/${mid}`, { plannedActivities: ["Changed by ops"] })).status === 403);
    expect("Assigned Ops Manager can't delete the milestone (403)", (await call(ops.id, "DELETE", `/api/milestones/${mid}`)).status === 403);
    expect("Leadership can't edit the milestone (403)", (await call(viewer.id, "PATCH", `/api/milestones/${mid}`, { title: "Viewer edit" })).status === 403);
    expect("Refused edits changed nothing", JSON.stringify((await db.milestone.findUniqueOrThrow({ where: { id: mid } })).plannedActivities) === JSON.stringify(plan));

    const next = ["Conduct school site assessments", "Procure cement and pipes", "Complete civil construction", "Conduct final inspection"];
    const edited = await call(pa.id, "PATCH", `/api/milestones/${mid}`, { plannedActivities: next });
    expect("Partnerships edit, add and remove activity lines (200)", edited.status === 200 && edited.data.changed === true, edited);
    const editAudit = await db.auditLog.findFirst({ where: { entityId: mid, action: "update" }, orderBy: { createdAt: "desc" } });
    expect("The edit is audited with the list before and after", JSON.stringify(editAudit?.before).includes("Procure construction materials") && JSON.stringify(editAudit?.after).includes("Procure cement and pipes"));
    alerts = await alertsFor(mid);
    expect("The edit sends the Ops Manager a second alert", alerts.length === 2 && alerts[1].message.includes("changed"));
    const same = await call(pa.id, "PATCH", `/api/milestones/${mid}`, { plannedActivities: next });
    expect("Saving the same list changes nothing and sends no alert", same.data.changed === false && (await alertsFor(mid)).length === 2);
    const tooMany = await call(pa.id, "PATCH", `/api/milestones/${mid}`, { plannedActivities: Array.from({ length: 21 }, (_, i) => `Step ${i}`) });
    expect("The API refuses more than 20 activities (400)", tooMany.status === 400);

    // ---- Reading: Ops, status page data, no change to recording ------------------------------
    const row = (await getMilestoneStatuses({ operationsManagerId: ops.id })).find((r) => r.milestone.id === mid);
    expect("The Ops Manager's milestone list carries the planned activities (read-only)", JSON.stringify(row?.milestone.plannedActivities) === JSON.stringify(next));
    const rec = await call(ops.id, "POST", `/api/milestones/${mid}/updates`, { requestId: randomUUID(), status: "ON_TRACK", note: `${TAG} cement arrived` });
    expect("The assigned Ops Manager still records progress (201)", rec.status === 201, rec);
    expect("Partnerships still can't record progress (403)", (await call(pa.id, "POST", `/api/milestones/${mid}/updates`, { requestId: randomUUID(), status: "ON_TRACK", note: "No" })).status === 403);
    expect("Another Ops Manager still can't record progress (403)", (await call(otherOps.id, "POST", `/api/milestones/${mid}/updates`, { requestId: randomUUID(), status: "ON_TRACK", note: "No" })).status === 403);
    const update = await db.progressUpdate.findFirstOrThrow({ where: { milestoneId: mid } });
    expect("Planned activities don't fill the update's Activities done (ms-4)", update.activitiesDone === null);
    expect("A milestone with progress can't be deleted, even by Partnerships (409)", (await call(pa.id, "DELETE", `/api/milestones/${mid}`)).status === 409);

    // ---- Delete ------------------------------------------------------------------------------
    const empty = await call(pa.id, "POST", `/api/projects/${project.id}/milestones`, { title: `${TAG} empty`, plannedDueDate: "2027-03-01" });
    const eid: string = empty.data.milestone.id;
    expect("Partnerships delete a milestone with no updates (200)", (await call(pa.id, "DELETE", `/api/milestones/${eid}`)).status === 200);
    const delAlerts = await alertsFor(eid);
    expect("The delete alerts the Ops Manager, linking to My milestones", delAlerts.length === 1 && delAlerts[0].href === "/ops" && delAlerts[0].message.includes("deleted"));
    const delAudit = await db.auditLog.findFirst({ where: { entityId: eid, action: "delete" } });
    expect("The delete is audited by Partnerships", delAudit?.actorId === pa.id);

    // ---- Import is Partnerships only (ms-2) --------------------------------------------------
    expect("An Ops Manager can't download a template (403)", (await call(ops.id, "GET", "/api/import/template?kind=milestones")).status === 403);
    expect("An Ops Manager can't import (403)", (await call(ops.id, "POST", "/api/import", { csv: "a,b\n1,2", kind: "milestones" })).status === 403);
    const tpl = await fetch(`${base}/api/import/template?kind=milestones`, { headers: { cookie: cookies.get(pa.id)! } });
    expect("Partnerships download the milestones template", tpl.status === 200 && (await tpl.text()).startsWith("project_name,milestone_title,planned_due_date"));
  } finally {
    const ms = (await db.milestone.findMany({ where: { projectId: project.id }, select: { id: true } })).map((m) => m.id);
    await db.alert.deleteMany({ where: { createdAt: { gte: startedAt }, OR: [{ message: { contains: TAG } }, { entityId: { in: ms } }] } });
    await db.project.delete({ where: { id: project.id } });
    await db.auditLog.deleteMany({
      where: { createdAt: { gte: startedAt }, OR: [{ entityId: { in: [project.id, ...ms] } }, { after: { path: ["title"], string_starts_with: TAG } }, { before: { path: ["title"], string_starts_with: TAG } }] },
    });
  }

  console.log(failed ? `\n${failed} check(s) failed` : "\nAll milestone ownership checks passed");
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
