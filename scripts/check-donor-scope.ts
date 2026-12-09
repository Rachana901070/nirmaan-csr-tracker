// npm run check:donor-scope (Partnerships refinements, R1, R3). Donor update project scope against the running app:
// only linked projects are offered and accepted, a forged project ID is refused, single, chosen and all-linked scopes
// cover exactly the right projects, and the scope survives edit, regenerate, approve and export.
// Run with the app started (demo mode on): CHECK_BASE_URL=http://localhost:3000 npm run check:donor-scope
// Creates donor updates and a temporary link, then removes everything it created.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { db } from "../lib/db";
import { asReportContent } from "../lib/donor-update/report-types";
import { sessionCookie } from "./lib/session";

const base = process.env.CHECK_BASE_URL ?? "http://localhost:3000";
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || detail === "" ? "" : `  (${typeof detail === "string" ? detail : JSON.stringify(detail)})`}`);
};
const call = (method: string, path: string, cookie: string | null, body?: object) =>
  fetch(base + path, {
    method,
    headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });

async function main() {
  const meera = await db.user.findFirstOrThrow({ where: { role: "PARTNERSHIPS" } });
  const vikram = await db.user.findFirstOrThrow({ where: { role: "OPERATIONS_MANAGER" } });
  const pk = await sessionCookie(base, meera.id);
  const ok = await sessionCookie(base, vikram.id);
  const bright = await db.donor.findFirstOrThrow({ where: { name: { startsWith: "Brightwater" } }, include: { projects: { include: { project: true } } } });
  const kestrel = await db.donor.findFirstOrThrow({ where: { name: { startsWith: "Kestrel" } }, include: { projects: true } });
  const linked = bright.projects.filter((l) => l.project.state === "ACTIVE").map((l) => l.project);
  const unrelated = await db.project.findFirstOrThrow({ where: { donors: { none: { donorId: bright.id } } } });
  const created: string[] = [];
  const period = { periodStart: "2026-09-01", periodEnd: "2026-11-30" };

  try {
    // ---- Picker API
    const pick = await call("GET", `/api/donors/${bright.id}/projects`, pk);
    const pj = await pick.json();
    const ids = (pj.projects as { id: string }[]).map((p) => p.id).sort();
    expect("Picker lists exactly the donor's active linked projects", pick.status === 200 && ids.join() === linked.map((p) => p.id).sort().join(), ids);
    expect("Picker never lists an unrelated project", !ids.includes(unrelated.id));
    expect("Picker shows vertical and program", pj.projects.every((p: { vertical: string; program: string }) => p.vertical && p.program));
    expect("Picker: Operations Manager gets 403", (await call("GET", `/api/donors/${bright.id}/projects`, ok)).status === 403);
    expect("Picker: signed out gets 401", (await call("GET", `/api/donors/${bright.id}/projects`, null)).status === 401);

    // ---- Forged scope
    const forged = await call("POST", "/api/donor-updates", pk, { donorId: bright.id, ...period, allLinked: false, projectIds: [linked[0].id, unrelated.id] });
    const fj = await forged.json();
    expect("A forged project ID is refused with 400 and a projectIds error", forged.status === 400 && !!fj.fieldErrors?.projectIds, fj);
    expect("…and nothing was saved", (await db.donorUpdate.count({ where: { donorId: bright.id, createdAt: { gt: new Date(Date.now() - 60_000) } } })) === 0);
    const otherDonors = await call("POST", "/api/donor-updates", pk, { donorId: kestrel.id, ...period, allLinked: false, projectIds: [linked.find((p) => !kestrel.projects.some((k) => k.projectId === p.id))!.id] });
    expect("Another donor's project can't be added to this donor's report", otherDonors.status === 400);
    const empty = await call("POST", "/api/donor-updates", pk, { donorId: bright.id, ...period, allLinked: false, projectIds: [] });
    expect("Choose projects with none chosen is refused", empty.status === 400);

    // ---- Single project
    const one = await call("POST", "/api/donor-updates", pk, { donorId: bright.id, ...period, allLinked: false, projectIds: [linked[0].id] });
    const oneId = (await one.json()).donorUpdate?.id as string;
    created.push(oneId);
    const oneRow = await db.donorUpdate.findUniqueOrThrow({ where: { id: oneId }, include: { projects: true, sources: { include: { progressUpdate: { include: { milestone: true } } } } } });
    const oneC = asReportContent(oneRow.content)!;
    expect("Single project: report covers only that project", one.status === 201 && oneC.projects.length === 1 && oneC.projects[0].id === linked[0].id);
    expect("Single project: scope saved (allLinked false, one project row)", !oneRow.allLinked && oneRow.projects.map((p) => p.projectId).join() === linked[0].id);
    expect("Single project: every source is from that project", oneRow.sources.every((s) => s.progressUpdate.milestone.projectId === linked[0].id));
    expect("Single project: no other project's name in the text", linked.slice(1).every((p) => !oneRow.body.includes(p.name)));

    // ---- Several chosen projects
    const two = await call("POST", "/api/donor-updates", pk, { donorId: bright.id, ...period, allLinked: false, projectIds: [linked[0].id, linked[1].id] });
    const twoId = (await two.json()).donorUpdate?.id as string;
    created.push(twoId);
    const twoC = asReportContent((await db.donorUpdate.findUniqueOrThrow({ where: { id: twoId } })).content)!;
    expect("Chosen projects: one section per chosen project, nothing else", twoC.projects.map((p) => p.id).sort().join() === [linked[0].id, linked[1].id].sort().join());
    expect("Chosen projects: each section's milestones belong to it", await sectionsOwnTheirMilestones(twoC));

    // ---- All linked
    const all = await call("POST", "/api/donor-updates", pk, { donorId: bright.id, ...period });
    const allId = (await all.json()).donorUpdate?.id as string;
    created.push(allId);
    const allRow = await db.donorUpdate.findUniqueOrThrow({ where: { id: allId }, include: { projects: true } });
    const allC = asReportContent(allRow.content)!;
    expect("All linked (default): covers every linked project with milestones", allRow.allLinked && allC.projects.length === linked.length, allC.projects.length);

    // ---- Scope through edit, regenerate (R3), approve, export
    const v1 = await db.donorUpdate.findUniqueOrThrow({ where: { id: oneId } });
    const edit = await call("PATCH", `/api/donor-updates/${oneId}`, pk, {
      version: v1.version, title: v1.title, intro: "Edited introduction for the check.", narratives: { [linked[0].id]: "Edited narrative." }, photos: {},
    });
    const afterEdit = asReportContent((await db.donorUpdate.findUniqueOrThrow({ where: { id: oneId } })).content)!;
    expect("Edit wording keeps the scope", edit.status === 200 && afterEdit.projects.length === 1 && afterEdit.intro === "Edited introduction for the check.");
    const sneaky = await call("PATCH", `/api/donor-updates/${oneId}`, pk, {
      version: v1.version + 1, title: v1.title, intro: "x".repeat(10), narratives: { [unrelated.id]: "Add me." }, photos: {},
    });
    expect("Edit can't add a project that isn't in the report", sneaky.status === 400);

    // R3: link the unrelated project to the donor, then regenerate both reports.
    const link = await db.projectDonor.create({ data: { projectId: unrelated.id, donorId: bright.id } });
    try {
      const vAll = (await db.donorUpdate.findUniqueOrThrow({ where: { id: allId } })).version;
      const rAll = await call("POST", `/api/donor-updates/${allId}/regenerate`, pk, { version: vAll });
      const rj = await rAll.json();
      const allAfter = asReportContent((await db.donorUpdate.findUniqueOrThrow({ where: { id: allId } })).content)!;
      expect("R3: all-linked draft picks up a newly linked project on regenerate", rAll.status === 200 && allAfter.projects.some((p) => p.id === unrelated.id));
      expect("R3: regenerate reports the project it added", (rj.projectChanges?.added ?? []).includes(unrelated.name), rj.projectChanges);

      const vOne = (await db.donorUpdate.findUniqueOrThrow({ where: { id: oneId } })).version;
      await call("POST", `/api/donor-updates/${oneId}/regenerate`, pk, { version: vOne });
      const oneAfter = await db.donorUpdate.findUniqueOrThrow({ where: { id: oneId }, include: { projects: true } });
      expect("R3: a chosen-projects draft keeps its projects on regenerate", asReportContent(oneAfter.content)!.projects.map((p) => p.id).join() === linked[0].id && !oneAfter.allLinked);
    } finally {
      await db.projectDonor.delete({ where: { id: link.id } });
    }

    const vA = (await db.donorUpdate.findUniqueOrThrow({ where: { id: oneId } })).version;
    const appr = await call("POST", `/api/donor-updates/${oneId}/approve`, pk, { version: vA });
    expect("Approve works on a visual report", appr.status === 200);
    const exp = await call("GET", `/donor-updates/${oneId}/print`, pk);
    const html = await exp.text();
    expect("Export shows only the chosen project", exp.status === 200 && html.includes(linked[0].name) && linked.slice(1).every((p) => !html.includes(p.name)));
    expect("Export has no audit trail, sources or edit controls", !/Audit trail|Built from \d+ recorded|Edit wording|Save changes/.test(html));
    const approvedContent = JSON.stringify((await db.donorUpdate.findUniqueOrThrow({ where: { id: oneId } })).content);
    expect("Approved report keeps its stored snapshot", approvedContent.includes(linked[0].id));
  } finally {
    await db.auditLog.deleteMany({ where: { entityType: "DonorUpdate", entityId: { in: created } } });
    await db.aiRun.deleteMany({ where: { donorUpdateId: { in: created } } });
    await db.donorUpdate.deleteMany({ where: { id: { in: created } } });
  }

  console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} check(s) FAILED.`);
  process.exitCode = failed ? 1 : 0;
}

async function sectionsOwnTheirMilestones(c: NonNullable<ReturnType<typeof asReportContent>>): Promise<boolean> {
  for (const p of c.projects) {
    const n = await db.milestone.count({ where: { id: { in: p.milestones.map((m) => m.id) }, projectId: p.id } });
    if (n !== p.milestones.length) return false;
  }
  return true;
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
