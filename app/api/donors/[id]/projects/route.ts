// GET /api/donors/:id/projects: the donor's linked active projects, for the New donor update project picker (R1).
// Partnerships only. Only projects linked to this donor are returned; the server checks the choice again on create.
import { apiError, requireUser } from "@/lib/access";
import { db } from "@/lib/db";
import { linkedActiveProjects } from "@/lib/donor-update/scope";

export async function GET(_request: Request, ctx: RouteContext<"/api/donors/[id]/projects">) {
  try {
    await requireUser("PARTNERSHIPS");
    const { id } = await ctx.params;
    const donor = await db.donor.findUnique({ where: { id }, select: { id: true } });
    if (!donor) return Response.json({ ok: false, error: "Donor not found." }, { status: 404 });
    const projects = await linkedActiveProjects(id);
    return Response.json({ ok: true, projects }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error);
  }
}
