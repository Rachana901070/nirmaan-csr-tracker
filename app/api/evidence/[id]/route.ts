// GET /api/evidence/:id[?size=thumb]  -> the photo, only for people allowed to see it (Task 19e, P5).
// DELETE /api/evidence/:id            -> remove it (project's Operations Manager or Partnerships), audited.
// The role check sits right here, next to the read (Vercel's advice for private blobs). Responses are never
// cached by shared caches, and the browser is told to revalidate every time, so a removed photo stays removed.
import { apiError, requireUser } from "@/lib/access";
import { canViewEvidence, deleteEvidence, findEvidence } from "@/lib/evidence/evidence";
import { readStoredFile } from "@/lib/evidence/storage";

export async function GET(request: Request, ctx: RouteContext<"/api/evidence/[id]">) {
  try {
    const user = await requireUser();
    const { id } = await ctx.params;
    const ev = await findEvidence(id);
    // Same answer for "doesn't exist" and "not yours", so nobody can probe for photos.
    if (!ev || !canViewEvidence(user, ev.progressUpdate.milestone.project.operationsManagerId)) {
      return Response.json({ ok: false, error: "Photo not found." }, { status: 404 });
    }
    const thumb = new URL(request.url).searchParams.get("size") === "thumb";
    const file = await readStoredFile(thumb && ev.thumbKey ? ev.thumbKey : ev.fileUrl);
    if (!file) return Response.json({ ok: false, error: "Photo not found." }, { status: 404 });
    return new Response(Buffer.from(file.bytes), {
      headers: {
        "Content-Type": "image/jpeg",
        "Content-Length": String(file.bytes.byteLength),
        "Cache-Control": "private, no-cache",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": "inline",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/evidence/[id]">) {
  try {
    const user = await requireUser("OPERATIONS_MANAGER", "PARTNERSHIPS");
    const { id } = await ctx.params;
    await deleteEvidence(user, id);
    return Response.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}
