// GET /api/health: proves the app can reach the database. Safe to keep: returns counts only.
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [users, projects, milestones] = await Promise.all([
      db.user.count(),
      db.project.count(),
      db.milestone.count(),
    ]);
    return Response.json({ ok: true, database: "connected", users, projects, milestones });
  } catch (error) {
    console.error("Health check failed", error);
    return Response.json({ ok: false, database: "unreachable" }, { status: 500 });
  }
}
