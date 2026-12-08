// POST /api/donor-updates { donorId, periodStart, periodEnd }: Partnerships generates a template draft (T10).
import { apiError, requireUser } from "@/lib/access";
import { donorUpdateCreateSchema, parseJson } from "@/lib/validation";
import { generateDonorUpdate } from "@/lib/donor-update/generate";

export async function POST(request: Request) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const input = await parseJson(request, donorUpdateCreateSchema);
    const created = await generateDonorUpdate(user, input);
    return Response.json({ ok: true, donorUpdate: created }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}