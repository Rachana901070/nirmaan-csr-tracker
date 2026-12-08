// Status view placeholder for Leadership and Partnerships (Task 9 builds the real one).
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/access";
import { AppHeader } from "@/components/app-header";

export default async function StatusPage() {
  const user = await requirePageUser("VIEWER", "PARTNERSHIPS");
  const projects = await db.project.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, programme: true, operationsManager: { select: { name: true } } },
  });

  return (
    <>
      <AppHeader user={user} />
      <main className="mx-auto w-full max-w-5xl space-y-4 p-4">
        <h1 className="text-xl font-semibold">All projects</h1>
        <ul className="grid gap-2 sm:grid-cols-2">
          {projects.map((p) => (
            <li key={p.id} className="rounded-lg border p-3">
              <p className="font-medium">{p.name}</p>
              <p className="text-sm text-muted-foreground">
                {p.programme} · {p.operationsManager.name}
              </p>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">Placeholder: latest status per milestone arrives in Task 9.</p>
      </main>
    </>
  );
}