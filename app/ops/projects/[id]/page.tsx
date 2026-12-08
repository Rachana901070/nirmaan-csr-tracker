// Operations Manager setup (plan T13, A14): add and maintain the milestones of an assigned project.
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { AccessError, requirePageUser, requireProjectWriter } from "@/lib/access";
import { dbDateKey, formatDate } from "@/lib/freshness";
import { AppHeader } from "@/components/app-header";
import { MilestoneForm } from "@/components/setup/milestone-form";

export const dynamic = "force-dynamic";

export default async function OpsProjectMilestones({ params }: PageProps<"/ops/projects/[id]">) {
  const user = await requirePageUser("OPERATIONS_MANAGER");
  const { id } = await params;
  try {
    await requireProjectWriter(user, id);
  } catch (error) {
    if (error instanceof AccessError) notFound();
    throw error;
  }
  const project = await db.project.findUniqueOrThrow({
    where: { id },
    include: { milestones: { orderBy: { sortOrder: "asc" }, include: { _count: { select: { progressUpdates: true } } } } },
  });

  return (
    <>
      <AppHeader user={user} />
      <main className="mx-auto w-full max-w-md space-y-5 px-4 py-5">
        <Link href="/ops" className="text-sm underline underline-offset-4">
          ← My milestones
        </Link>
        <div>
          <h1 className="text-xl font-semibold">{project.name}</h1>
          <p className="text-sm text-muted-foreground">
            {project.location} · {formatDate(project.startDate)} to {formatDate(project.endDate)}
          </p>
        </div>

        <section className="rounded-xl border bg-white p-4">
          <MilestoneForm mode="add" projectId={project.id} />
        </section>

        <section className="space-y-3" aria-labelledby="ms">
          <h2 id="ms" className="text-sm font-semibold">
            Milestones ({project.milestones.length})
          </h2>
          {project.milestones.length === 0 && (
            <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">No milestones yet. Add the first one above.</p>
          )}
          {project.milestones.map((m) => (
            <div key={m.id} className="rounded-xl border bg-white p-4">
              <MilestoneForm mode="edit" milestoneId={m.id} title={m.title} plannedDueDate={dbDateKey(m.plannedDueDate)} />
              <p className="mt-2 text-xs text-muted-foreground">
                {m._count.progressUpdates} progress update{m._count.progressUpdates === 1 ? "" : "s"} recorded. Changes are kept in the audit log.
              </p>
            </div>
          ))}
        </section>
      </main>
    </>
  );
}
