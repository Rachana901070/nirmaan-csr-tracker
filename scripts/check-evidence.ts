// npm run check:evidence (Task 19e). Evidence privacy and access, against the running app (demo mode).
// Makes its own test project, milestone and update, and removes them (and their files) at the end.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import sharp from "sharp";
import { db } from "../lib/db";
import { anyProgramId } from "./lib/hierarchy";
import { readStoredFile } from "../lib/evidence/storage";
import { sessionCookie } from "./lib/session";

const base = process.env.CHECK_BASE_URL ?? "http://localhost:3000";
const TAG = `zz-evidence-check-${Date.now()}`;
let failed = 0;
function expect(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok || detail === undefined ? "" : ` (${JSON.stringify(detail)})`}`);
  if (!ok) failed++;
}

async function photoWithLocation(width = 3000, height = 2000): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: "#4a7" } })
    .withExif({ IFD0: { Make: "TestCam", Artist: "Field Officer" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "18/1 31/1 0/1" } })
    .withXmp('<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:exif="http://ns.adobe.com/exif/1.0/" exif:GPSLatitude="18,31N"/></rdf:RDF></x:xmpmeta>')
    .jpeg()
    .toBuffer();
}

async function main() {
  const up = await fetch(`${base}/api/health`).then((r) => r.ok).catch(() => false);
  if (!up) throw new Error(`The app isn't running at ${base}.`);

  const [owner, otherOps] = await db.user.findMany({ where: { role: "OPERATIONS_MANAGER" }, orderBy: { name: "asc" }, take: 2 });
  const pa = await db.user.findFirstOrThrow({ where: { role: "PARTNERSHIPS" } });
  const viewer = await db.user.findFirstOrThrow({ where: { role: "VIEWER" } });
  const project = await db.project.create({
    data: { name: TAG, programme: "Test", programId: await anyProgramId(), location: "Test", startDate: new Date("2026-01-01"), endDate: new Date("2027-12-31"), operationsManagerId: owner.id, state: "ACTIVE" },
  });
  const milestone = await db.milestone.create({ data: { projectId: project.id, title: "Test milestone", plannedDueDate: new Date("2027-06-01") } });
  const update = await db.progressUpdate.create({
    data: { milestoneId: milestone.id, status: "ON_TRACK", note: "Test", recordedById: owner.id, requestId: `${TAG}-1` },
  });
  const cookie = new Map<string, string>();
  for (const u of [owner, otherOps, pa, viewer]) cookie.set(u.id, await sessionCookie(base, u.id));

  const upload = async (userId: string | null, file: Buffer | Uint8Array, fields: Record<string, string> = { caption: "New toilet block, school 2", consent: "yes" }, updateId = update.id) => {
    const form = new FormData();
    form.set("file", new Blob([new Uint8Array(file)], { type: "image/jpeg" }), "photo.jpg");
    for (const [k, v] of Object.entries(fields)) form.set(k, v);
    const res = await fetch(`${base}/api/progress-updates/${updateId}/evidence`, { method: "POST", body: form, headers: { origin: base, ...(userId ? { cookie: cookie.get(userId)! } : {}) } });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  const view = (userId: string | null, id: string, thumb = false) =>
    fetch(`${base}/api/evidence/${id}${thumb ? "?size=thumb" : ""}`, { headers: userId ? { cookie: cookie.get(userId)! } : {} });

  try {
    const original = await photoWithLocation();
    const before = await sharp(original).metadata();
    expect("Test photo really carries camera and GPS data", !!before.exif && !!before.xmp);

    // --- Upload rules ---
    expect("Signed out: upload refused (401)", (await upload(null, original)).status === 401);
    expect("Another Ops Manager can't upload here (403)", (await upload(otherOps.id, original)).status === 403);
    expect("Partnerships can't upload (403)", (await upload(pa.id, original)).status === 403);
    expect("Leadership can't upload (403)", (await upload(viewer.id, original)).status === 403);
    const noConsent = await upload(owner.id, original, { caption: "Toilet block" });
    expect("Without the consent tick: refused (400)", noConsent.status === 400 && !!noConsent.body.fieldErrors?.consent, noConsent);
    expect("Caption with a phone number: refused (400)", (await upload(owner.id, original, { caption: "Call 98765 43210", consent: "yes" })).status === 400);
    expect("Not an image (text renamed .jpg): refused (400)", (await upload(owner.id, new TextEncoder().encode("not really a photo"))).status === 400);
    const huge = new Uint8Array(5 * 1024 * 1024);
    expect("Over 4 MB: refused", [400, 413].includes((await upload(owner.id, huge)).status));

    const ok = await upload(owner.id, original);
    expect("Assigned Ops Manager uploads with consent and caption (201)", ok.status === 201, ok);
    const id: string = ok.body.evidence?.id;
    const row = await db.evidence.findUniqueOrThrow({ where: { id } });
    expect("Row records uploader and consent", row.uploadedById === owner.id && row.consentConfirmed);
    expect("Stored as a private storage key, not a public URL", !/^https?:/.test(row.fileUrl));

    // --- Privacy of the stored file ---
    const stored = await readStoredFile(row.fileUrl);
    const meta = await sharp(Buffer.from(stored!.bytes)).metadata();
    expect("Stored photo has NO EXIF (camera, GPS)", !meta.exif, Object.keys(meta));
    expect("Stored photo has NO XMP (location)", !meta.xmp);
    expect("Stored photo has no IPTC", !meta.iptc);
    expect("Stored bytes don't contain the camera name", !Buffer.from(stored!.bytes).includes(Buffer.from("TestCam")));
    expect("Shrunk to at most 2000 px", Math.max(meta.width ?? 0, meta.height ?? 0) <= 2000, [meta.width, meta.height]);

    // --- Who can see it ---
    const ownerView = await view(owner.id, id);
    expect("Ops Manager of the project can view (200)", ownerView.status === 200);
    expect("Response is never cached by shared caches", /private/.test(ownerView.headers.get("cache-control") ?? ""));
    expect("Response forbids type sniffing", ownerView.headers.get("x-content-type-options") === "nosniff");
    const served = await sharp(Buffer.from(await ownerView.arrayBuffer())).metadata();
    expect("Served photo has no EXIF or XMP either", !served.exif && !served.xmp);
    expect("Partnerships can view (200)", (await view(pa.id, id)).status === 200);
    expect("Leadership can view (200, internal only)", (await view(viewer.id, id)).status === 200);
    expect("Another Ops Manager gets 404 (not even told it exists)", (await view(otherOps.id, id)).status === 404);
    expect("Signed out gets 401", (await view(null, id)).status === 401);
    const thumb = await sharp(Buffer.from(await (await view(pa.id, id, true)).arrayBuffer())).metadata();
    expect("Preview is at most 480 px and clean", Math.max(thumb.width ?? 0, thumb.height ?? 0) <= 480 && !thumb.exif);

    // --- Limits ---
    await upload(owner.id, await photoWithLocation(800, 600));
    await upload(owner.id, await photoWithLocation(800, 600));
    const fourth = await upload(owner.id, await photoWithLocation(800, 600));
    expect("A 4th photo on one update is refused (409)", fourth.status === 409, fourth.status);
    await db.project.update({ where: { id: project.id }, data: { state: "ARCHIVED" } });
    const update2 = await db.progressUpdate.create({ data: { milestoneId: milestone.id, status: "ON_TRACK", note: "Test 2", recordedById: owner.id, requestId: `${TAG}-2` } });
    expect("Archived project: upload refused (409)", (await upload(owner.id, original, undefined, update2.id)).status === 409);
    await db.project.update({ where: { id: project.id }, data: { state: "ACTIVE" } });

    // --- Removal ---
    const del = (userId: string) => fetch(`${base}/api/evidence/${id}`, { method: "DELETE", headers: { origin: base, cookie: cookie.get(userId)! } }).then((r) => r.status);
    expect("Leadership can't remove (403)", (await del(viewer.id)) === 403);
    expect("Another Ops Manager can't remove (403)", (await del(otherOps.id)) === 403);
    expect("Project's Ops Manager removes it (200)", (await del(owner.id)) === 200);
    expect("Removed photo is gone (404)", (await view(pa.id, id)).status === 404);
    expect("Removed file is deleted from storage", (await readStoredFile(row.fileUrl)) === null);
    const audit = await db.auditLog.findMany({ where: { entityType: "Evidence", entityId: id }, orderBy: { createdAt: "asc" } });
    expect("Upload and removal are both in the audit trail", audit.map((a) => a.action).join(",") === "upload,delete", audit.map((a) => a.action));
  } finally {
    const rest = await db.evidence.findMany({ where: { progressUpdate: { milestone: { projectId: project.id } } }, select: { fileUrl: true, thumbKey: true } });
    const { deleteFiles } = await import("../lib/evidence/storage");
    await deleteFiles(rest.flatMap((e) => [e.fileUrl, ...(e.thumbKey ? [e.thumbKey] : [])]));
    const ids = (await db.evidence.findMany({ where: { progressUpdate: { milestone: { projectId: project.id } } }, select: { id: true } })).map((e) => e.id);
    await db.auditLog.deleteMany({ where: { entityType: "Evidence", entityId: { in: [...ids] } } });
    await db.project.delete({ where: { id: project.id } }); // cascades to milestone, updates, evidence rows
  }

  console.log(failed ? `\n${failed} evidence check(s) FAILED` : "\nAll evidence checks passed");
  if (failed) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
