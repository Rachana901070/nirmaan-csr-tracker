// GET /api/me -> who the current demo user is (401 if none picked). Handy for checks and later screens.
import { apiError, requireUser } from "@/lib/access";

export async function GET() {
  try {
    const user = await requireUser();
    return Response.json({ ok: true, user });
  } catch (error) {
    return apiError(error);
  }
}