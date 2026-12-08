// Ops home placeholder (Task 7 builds the real screen). Proves the role and assignment checks work.
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/access";
import { AppHeader } from "@/components/app-header";

export default async function OpsHome() {
  const user = await requirePageUser("OPERATIONS_MANAGER");
  const projects = await db.project.findMany({
    where: { operationsManagerId: user.id },
    orderBy: { name: "asc" },
    select: { id: true, name: true, location: true, _count: { select: { milestones: true } } },
  });

  return (
    <>
      <AppHeader user={user} />
      <main className="mx-auto w-full max-w-md space-y-4 p-4">
        <h1 className="text-xl font-semibold">My projects</h1>
        <ul className="space-y-2">
          {projects.map((p) => (
            <li key={p.id} className="rounded-lg border p-3">
              <p className="font-medium">{p.name}</p>
              <p className="text-sm text-muted-foreground">
                {p.location} · {p._count.milestones} milestones
              </p>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">Placeholder: the milestone list and update form arrive in Tasks 7 and 8.</p>
      </main>
    </>
  );
}