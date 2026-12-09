// POST /api/progress-updates/:id/evidence  (multipart: file, caption, consent=yes) -> attach one photo (Task 19e).
// Only the project's Operations Manager. The photo is decoded, stripped of location/camera data and stored privately.
import { apiError, requireUser } from "@/lib/access";
import { addEvidence } from "@/lib/evidence/evidence";
import { EvidenceFileError, MAX_UPLOAD_BYTES } from "@/lib/evidence/process";

export async function POST(request: Request, ctx: RouteContext<"/api/progress-updates/[id]/evidence">) {
  try {
    const user = await requireUser("OPERATIONS_MANAGER");
    const { id } = await ctx.params;
    const length = Number(request.headers.get("content-length") ?? 0);
    if (length > MAX_UPLOAD_BYTES + 64 * 1024) {
      return Response.json({ ok: false, error: "The photo is too large. Use one under 4 MB." }, { status: 413 });
    }
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!form || !(file instanceof File)) return Response.json({ ok: false, error: "Choose a photo to upload." }, { status: 400 });
    const evidence = await addEvidence(user, id, {
      file: new Uint8Array(await file.arrayBuffer()),
      caption: form.get("caption"),
      consent: form.get("consent") === "yes",
    });
    return Response.json({ ok: true, evidence }, { status: 201 });
  } catch (error) {
    if (error instanceof EvidenceFileError) return Response.json({ ok: false, error: error.message }, { status: 400 });
    return apiError(error);
  }
}
