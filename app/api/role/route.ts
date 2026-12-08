// POST /api/role  { userId }  -> picks a demo user (and so a role). Anyone may call it (D5, demo only).
// DELETE /api/role            -> clears the choice.
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { DEMO_USER_COOKIE, apiError } from "@/lib/access";
import { ROLE_HOME } from "@/lib/roles";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const userId = typeof body?.userId === "string" ? body.userId : null;
    if (!userId) return Response.json({ ok: false, error: "userId is required." }, { status: 400 });

    const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, name: true, role: true } });
    if (!user) return Response.json({ ok: false, error: "Unknown user. Reload the page." }, { status: 404 });

    (await cookies()).set(DEMO_USER_COOKIE, user.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7, // a week: enough for the whole hackathon
    });
    return Response.json({ ok: true, user, home: ROLE_HOME[user.role] });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE() {
  (await cookies()).delete(DEMO_USER_COOKIE);
  return Response.json({ ok: true });
}