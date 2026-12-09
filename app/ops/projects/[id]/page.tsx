// Operations Manager setup (plan T13, A14): add and maintain the milestones of an assigned project.
// R1: delete a milestone while it has no progress updates. An archived project is shown read-only.
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { AccessError, requirePageUser, requireProjectWriter } from "@/lib/access";
import { dbDateKey, formatDate } from "@/lib/freshness";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { Notice } from "@/components/ui/notice";
import { EmptyState } from "@/components/ui/empty-state";
import { MilestoneForm } from "@/components/setup/milestone-form";
import { ConfirmAction } from "@/components/removal/confirm-action";

export const metadata = { title: "Project milestones" };

export const dynamic = "force-dynamic";

export default async function OpsProjectMilestones({ params }: PageProps<"/ops/projects/[id]">) {
  const user = await requirePageUser("OPERATIONS_MANAGER");
  const { id } = await params;
  try {
    await requireProjectWriter(user, id, { allowArchived: true });
  } catch (error) {
    if (error instanceof AccessError) notFound();
    throw error;
  }
  const project = await db.project.findUniqueOrThrow({
    where: { id },
    include: { milestones: { orderBy: { sortOrder: "asc" }, include: { _count: { select: { progressUpdates: true } } } } },
  });
  const readOnly = project.state === "ARCHIVED";

  return (
    <AppShell user={user} width="narrow">
      <div className="space-y-5">
        <PageHeader
          back={{ href: "/ops", label: "My milestones" }}
          title={project.name}
          description={`${project.location} · ${formatDate(project.startDate)} to ${formatDate(project.endDate)}`}
        />

        {readOnly ? (
          <Notice tone="warning" title="This project is archived">
            Its milestones are read-only. Partnerships can restore it from the Projects page.
          </Notice>
        ) : (
          <section className="rounded-2xl border border-slate-200/70 bg-white shadow-card p-4">
            <MilestoneForm mode="add" projectId={project.id} />
          </section>
        )}

        <section className="space-y-3" aria-labelledby="ms">
          <h2 id="ms" className="text-sm font-semibold">
            Milestones ({project.milestones.length})
          </h2>
          {project.milestones.length === 0 && (
            <EmptyState title="No milestones yet">Add the first one above.</EmptyState>
          )}
          {project.milestones.map((m) => (
            <div key={m.id} className="rounded-2xl border border-slate-200/70 bg-white shadow-card p-4">
              {readOnly ? (
                <p className="text-sm font-medium break-words">{m.title} · due {formatDate(m.plannedDueDate)}</p>
              ) : (
                <MilestoneForm mode="edit" milestoneId={m.id} title={m.title} plannedDueDate={dbDateKey(m.plannedDueDate)} />
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                {m._count.progressUpdates} progress update{m._count.progressUpdates === 1 ? "" : "s"} recorded. Changes are kept in the audit log.
                {!readOnly && m._count.progressUpdates > 0 ? " It has updates, so it can't be deleted; edit it instead." : ""}
              </p>
              {!readOnly && m._count.progressUpdates === 0 && (
                <div className="mt-1">
                  <ConfirmAction
                    label="Delete milestone"
                    question={`Delete milestone "${m.title}"?`}
                    consequences={["It has no progress updates, so nothing else is affected.", "This can't be undone. A copy is kept in the audit log."]}
                    confirmLabel="Delete milestone"
                    url={`/api/milestones/${m.id}`}
                    method="DELETE"
                  />
                </div>
              )}
            </div>
          ))}
        </section>
      </div>
    </AppShell>
  );
}
