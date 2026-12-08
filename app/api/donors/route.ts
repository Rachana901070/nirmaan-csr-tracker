// POST /api/donors: Partnerships adds a donor (R2, create only). The contact email stays Partnerships-only.
import { apiError, requireUser } from "@/lib/access";
import { donorCreateSchema, parseJson } from "@/lib/validation";
import { createDonor } from "@/lib/setup/removal";

export async function POST(request: Request) {
  try {
    const user = await requireUser("PARTNERSHIPS");
    const input = await parseJson(request, donorCreateSchema);
    const donor = await createDonor(user, input);
    return Response.json({ ok: true, donor: { id: donor.id, name: donor.name } }, { status: 201 });
  } catch (error) {
    return apiError(error);
  }
}
