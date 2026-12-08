// Role picker (D5): anyone can enter as any seeded person. Stated openly as demo-only.
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/access";
import { RolePicker } from "@/components/role-picker";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [users, current] = await Promise.all([
    db.user.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true, managedProjects: { select: { name: true }, orderBy: { name: "asc" } } },
    }),
    getCurrentUser(),
  ]);

  const pickerUsers = users.map((u) => ({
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

  return (
    <main className="mx-auto w-full max-w-md flex-1 space-y-6 p-6">
      <div className="space-y-2">
        <p className="text-sm font-medium text-muted-foreground">Nirmaan CSR Tracker</p>
        <h1 className="text-2xl font-semibold tracking-tight">Who are you today?</h1>
        <p className="text-sm text-muted-foreground">
          Demo build with fictional data. Pick a person to see the app as their role. Real sign-in replaces this
          screen after the hackathon.
        </p>
      </div>
      {pickerUsers.length === 0 ? (
        <p className="text-sm">No people found. Run <code>npm run db:seed</code> first.</p>
      ) : (
        <RolePicker users={pickerUsers} currentUserId={current?.id} />
      )}
      <p className="text-xs text-muted-foreground">
        Build {process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local"}
      </p>
    </main>
  );
}