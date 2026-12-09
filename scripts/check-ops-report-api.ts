// npm run check:ops-report-api (portal refinements, sections 9 to 13). Operations Manager reports against the running app:
// who can generate and open what, scope and period rules, matching report and evidence, the package and its photo rules,
// and that generating and downloading change no project, milestone, progress update or photo.
// Run with the app started in demo mode: CHECK_BASE_URL=http://localhost:3000 npm run check:ops-report-api
// Creates reports and removes them at the end; flips one photo's consent flag for a moment and restores it.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { db } from "../lib/db";
import { asOpsReportContent } from "../lib/ops-report/types";
import { sessionCookie } from "./lib/session";
import { readWorkbook, unzip } from "./lib/unzip";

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

async function fingerprint() {
  const [updates, milestones, evidence, projects, lastUpdate] = await Promise.all([
    db.progressUpdate.count(), db.milestone.count(), db.evidence.count(),
    db.project.findMany({ select: { id: true, updatedAt: true, state: true }, orderBy: { id: "asc" } }),
    db.milestone.findMany({ select: { id: true, updatedAt: true }, orderBy: { id: "asc" } }),
  ]);
  return JSON.stringify({ updates, milestones, evidence, projects, lastUpdate });
}

async function main() {
  const ananya = await db.user.findFirstOrThrow({ where: { name: { startsWith: "Ananya" } }, include: { managedProjects: { orderBy: { name: "asc" } } } });
  const vikram = await db.user.findFirstOrThrow({ where: { name: { startsWith: "Vikram" } }, include: { managedProjects: true } });
  const meera = await db.user.findFirstOrThrow({ where: { role: "PARTNERSHIPS" } });
  const viewer = await db.user.findFirstOrThrow({ where: { role: "VIEWER" } });
  const [ak, vk, pk, lk] = await Promise.all([ananya, vikram, meera, viewer].map((u) => sessionCookie(base, u.id)));
  const digital = ananya.managedProjects.find((p) => p.name.startsWith("Digital Skills"))!;
  const health = ananya.managedProjects.find((p) => p.name.startsWith("Primary Health"))!;
  const nov = { periodStart: "2026-11-01", periodEnd: "2026-11-30" };
  const before = await fingerprint();
  const startedAt = new Date();

  try {
    // ---- Who can generate
    expect("Signed out: 401", (await call("POST", "/api/ops-reports", null, { allAssigned: true, ...nov })).status === 401);
    expect("Partnerships: 403", (await call("POST", "/api/ops-reports", pk, { allAssigned: true, ...nov })).status === 403);
    expect("Leadership: 403", (await call("POST", "/api/ops-reports", lk, { allAssigned: true, ...nov })).status === 403);
    const forged = await call("POST", "/api/ops-reports", vk, { allAssigned: false, projectIds: [digital.id], ...nov });
    const fj = await forged.json();
    expect("Another manager's project is refused with a projectIds error", forged.status === 400 && !!fj.fieldErrors?.projectIds, fj);
    const mixed = await call("POST", "/api/ops-reports", ak, { allAssigned: false, projectIds: [digital.id, vikram.managedProjects[0].id], ...nov });
    expect("Own plus someone else's project is refused as a whole", mixed.status === 400);
    expect("…and nothing was saved", (await db.opsReport.count({ where: { generatedAt: { gte: startedAt } } })) === 0);

    // ---- Input rules
    expect("End before start: 400", (await call("POST", "/api/ops-reports", ak, { allAssigned: true, periodStart: "2026-11-30", periodEnd: "2026-11-01" })).status === 400);
    expect("Not a date: 400", (await call("POST", "/api/ops-reports", ak, { allAssigned: true, periodStart: "yesterday", periodEnd: "2026-11-01" })).status === 400);
    expect("Longer than two years: 400", (await call("POST", "/api/ops-reports", ak, { allAssigned: true, periodStart: "2023-01-01", periodEnd: "2026-11-30" })).status === 400);
    expect("Choose projects with none chosen: 400", (await call("POST", "/api/ops-reports", ak, { allAssigned: false, projectIds: [], ...nov })).status === 400);
    expect("No body: 400", (await call("POST", "/api/ops-reports", ak)).status === 400);

    // ---- Single project
    const s = await call("POST", "/api/ops-reports", ak, { allAssigned: false, projectIds: [digital.id], ...nov });
    const sj = await s.json();
    expect("Single project report generated", s.status === 200 && sj.ok && /^OMR-\d{8}-[0-9A-Z]{6}$/.test(sj.reference), sj);
    const single = await db.opsReport.findUniqueOrThrow({ where: { id: sj.id } });
    const sc = asOpsReportContent(single.content)!;
    expect("Single: exactly that project", sc.projects.length === 1 && sc.projects[0].id === digital.id && single.ownerId === ananya.id);
    expect("Single: no donor information in the snapshot", !/donor|contactEmail/i.test(JSON.stringify(single.content)), "");
    const dbUpdates = await db.progressUpdate.count({ where: { milestone: { projectId: digital.id }, recordedAt: { gte: new Date("2026-10-31T18:30:00Z"), lt: new Date("2026-11-30T18:30:00Z") } } });
    expect("Single: updates in period match the database (India dates)", sc.overview.updatesInPeriod === dbUpdates, { report: sc.overview.updatesInPeriod, db: dbUpdates });
    expect("Single: photos are the consent-confirmed November ones only", sc.projects[0].photos.length === 2 && sc.projects[0].photos.every((p) => p.recordedOn >= "2026-11-01" && p.recordedOn <= "2026-11-30"), sc.projects[0].photos);

    // ---- Multi and all
    const m = await (await call("POST", "/api/ops-reports", ak, { allAssigned: false, projectIds: [health.id, digital.id], ...nov })).json();
    const multi = asOpsReportContent((await db.opsReport.findUniqueOrThrow({ where: { id: m.id } })).content)!;
    expect("Multi: both projects, name order", multi.projects.map((p) => p.id).join() === [digital.id, health.id].join());
    expect("Multi: overview adds the projects up", multi.overview.milestones === multi.projects.reduce((n, p) => n + p.metrics.milestones, 0) && multi.overview.updatesInPeriod === multi.projects.reduce((n, p) => n + p.metrics.updatesInPeriod, 0));
    const a = await (await call("POST", "/api/ops-reports", ak, { allAssigned: true, ...nov })).json();
    const allRow = await db.opsReport.findUniqueOrThrow({ where: { id: a.id } });
    expect("All: every assigned project with milestones, flagged as all", allRow.allAssigned && allRow.projectIds.length === 2);
    const big = await call("POST", "/api/ops-reports", ak, { allAssigned: true, periodStart: "2025-01-01", periodEnd: "2026-12-09" });
    expect("Large period (nearly two years) works", big.status === 200);
    const e = await (await call("POST", "/api/ops-reports", ak, { allAssigned: true, periodStart: "2025-01-01", periodEnd: "2025-01-31" })).json();
    const emptyC = asOpsReportContent((await db.opsReport.findUniqueOrThrow({ where: { id: e.id } })).content)!;
    expect("Empty period: report made, zero updates, each project says so", emptyC.overview.updatesInPeriod === 0 && emptyC.projects.every((p) => p.period.length === 0));

    // ---- Opening and downloading: owner only
    expect("Owner opens the report page", (await call("GET", `/ops/reports/${sj.id}`, ak)).status === 200);
    // The page streams behind app/ops/loading.tsx, so the not-found page can arrive with status 200 (a Next.js streaming
    // rule); what matters is that nothing of the report is sent. Checked on the body.
    const hidden = async (path: string) => {
      const res = await call("GET", path, vk);
      const html = await res.text();
      return (res.status === 404 || /couldn('|&apos;|&#x27;)t find that page/i.test(html)) && !html.includes(sj.reference) && !html.includes(digital.name);
    };
    expect("Another manager sees not found on the report page, with nothing of the report", await hidden(`/ops/reports/${sj.id}`));
    expect("Another manager sees not found on the print page, with nothing of the report", await hidden(`/ops/reports/${sj.id}/print`));
    expect("Another manager gets 404 on the evidence file", (await call("GET", `/api/ops-reports/${sj.id}/evidence`, vk)).status === 404);
    expect("Another manager gets 404 on the package", (await call("GET", `/api/ops-reports/${sj.id}/package`, vk)).status === 404);
    expect("Partnerships gets 404 on the evidence file", (await call("GET", `/api/ops-reports/${sj.id}/evidence`, pk)).status === 404);
    expect("Signed out gets 401 on the evidence file", (await call("GET", `/api/ops-reports/${sj.id}/evidence`, null)).status === 401);
    expect("Unknown report: 404 (same as not yours)", (await call("GET", `/api/ops-reports/nope/evidence`, ak)).status === 404);
    const list = await (await call("GET", "/ops/reports", vk)).text();
    expect("Another manager's list doesn't show the report", !list.includes(sj.reference));

    // ---- Evidence file matches the report
    const ev = await call("GET", `/api/ops-reports/${sj.id}/evidence`, ak);
    const evBytes = Buffer.from(await ev.arrayBuffer());
    expect("Evidence: xlsx content type and a reference-only file name", ev.headers.get("content-type")?.includes("spreadsheetml") === true && ev.headers.get("content-disposition") === `attachment; filename="${sj.reference}-source-evidence.xlsx"`, ev.headers.get("content-disposition"));
    const wb = readWorkbook(evBytes);
    const info = new Map(wb.sheets.get("Report information")!.slice(1).map((r) => [r[0], r[1]]));
    expect("Evidence: same reference, period and project as the report", info.get("Report reference") === sj.reference && info.get("Reporting period start") === "2026-11-01" && info.get("Project IDs") === digital.id);
    expect("Evidence: same figures as the report", Number(info.get("Milestones")) === sc.overview.milestones && Number(info.get("Updates recorded in the period")) === sc.overview.updatesInPeriod);
    const ups = wb.sheets.get("Progress updates")!;
    const noteCol = ups[0].indexOf("Progress note (as recorded)");
    const idCol = ups[0].indexOf("Update ID");
    const stored = await db.progressUpdate.findMany({ where: { id: { in: ups.slice(1).map((r) => r[idCol]) } }, select: { id: true, note: true } });
    expect("Evidence: every progress note is byte-for-byte the stored note", stored.length === ups.length - 1 && stored.every((u) => ups.find((r) => r[idCol] === u.id)![noteCol] === u.note));
    expect("Evidence: no storage keys or URLs", !evBytes.toString("latin1").match(/blob\.vercel|\.data\/evidence|fileUrl/));
    const again = Buffer.from(await (await call("GET", `/api/ops-reports/${sj.id}/evidence`, ak)).arrayBuffer());
    expect("Evidence: downloading again gives identical bytes (frozen snapshot)", again.equals(evBytes));
    const print = await (await call("GET", `/ops/reports/${sj.id}/print`, ak)).text();
    expect("PDF page carries the same reference and the internal label", print.includes(sj.reference) && print.includes("Internal"));

    // ---- Package
    const pkg = await call("GET", `/api/ops-reports/${sj.id}/package`, ak);
    const files = unzip(Buffer.from(await pkg.arrayBuffer()));
    expect("Package: README, evidence workbook and the 2 report photos", files.has("README.txt") && files.has(`${sj.reference}-source-evidence.xlsx`) && [...files.keys()].filter((k) => k.startsWith("photos/")).length === 2, [...files.keys()]);
    expect("Package: the workbook inside is the same file", files.get(`${sj.reference}-source-evidence.xlsx`)!.equals(evBytes));
    const photoId = sc.projects[0].photos[0].id;
    await db.evidence.update({ where: { id: photoId }, data: { consentConfirmed: false } });
    try {
      const files2 = unzip(Buffer.from(await (await call("GET", `/api/ops-reports/${sj.id}/package`, ak)).arrayBuffer()));
      expect("Package: a photo no longer permitted is left out", !files2.has(`photos/${photoId}.jpg`) && [...files2.keys()].filter((k) => k.startsWith("photos/")).length === 1);
      expect("Package: the README says it was left out", files2.get("README.txt")!.toString().includes(`${photoId}`) && /no longer available/.test(files2.get("README.txt")!.toString()));
    } finally {
      await db.evidence.update({ where: { id: photoId }, data: { consentConfirmed: true } });
    }

    // ---- Read only
    expect("Generating and downloading changed no project, milestone, update or photo", (await fingerprint()) === before);
  } finally {
    const removed = await db.opsReport.deleteMany({ where: { generatedAt: { gte: startedAt } } });
    console.log(`(cleaned up ${removed.count} test reports)`);
  }
  console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed.");
  await db.$disconnect();
  process.exit(failed ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  await db.$disconnect();
  process.exit(1);
});
