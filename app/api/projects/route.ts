// POST /api/projects: Partnerships creates a project and assigns its Operations Manager (A14).
import { apiError, requireUser } from "@/lib/access";
import { parseJson, projectCreateSchema } from "@/lib/validation";
import { createProject } from "@/lib/setup/setup";

export async function POST(request: Request) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const input = await parseJson(request, projectCreateSchema);
    return Response.json({ ok: true, project: await createProject(user, input) }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
