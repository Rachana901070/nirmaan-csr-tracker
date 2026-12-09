// The people offered in "Explore demo workspace" (portal refinements, section 1). Null when demo mode is off, so the
// section is not rendered at all; /api/demo-login refuses on its own as well.
import { db } from "@/lib/db";
import { isDemoMode } from "@/lib/demo-mode";
import type { DemoPerson } from "@/components/auth/sign-in-screen";

/** The demo people for the folded demo section, or null when demo mode is off. */
export async function demoPeople(): Promise<DemoPerson[] | null> {
  if (!isDemoMode()) return null;
  const users = await db.user.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, role: true, managedProjects: { select: { name: true }, orderBy: { name: "asc" } } },
  });
  return users.map((u) => ({
    id: u.id,
    name: u.name,
    role: u.role,
    detail:
      u.role === "OPERATIONS_MANAGER"
        ? u.managedProjects.map((p) => p.name).join(" · ") || "No projects assigned"
        : u.role === "PARTNERSHIPS"
          ? "Projects, donors and donor updates"
          : "Read-only view of all projects",
  }));
}
