// Partnerships: a project's milestones (decisions A14 change, ms-1). Compact rows; each opens to edit its title,
// due date and planned activities. Delete only while a milestone has no progress updates (R1).
// Archived projects are read-only. Every change is audited and alerts the project's Ops Manager (ms-5).
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/access";
import { dbDateKey, formatDate } from "@/lib/freshness";
import { PROJECT_STATE_LABELS } from "@/lib/validation";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { Notice } from "@/components/ui/notice";
import { ProgressBar } from "@/components/ui/progress-bar";
import { VerticalIcon } from "@/components/ui/vertical-icon";
import { PROGRAM_SELECT, programLabel } from "@/lib/hierarchy/types";
import { StatusBadge } from "@/components/status-badge";
import { MilestoneForm } from "@/components/setup/milestone-form";
import { ConfirmAction } from "@/components/removal/confirm-action";
import { IconChevronDown, IconPlus, IconUpload } from "@/components/ui/icons";

export const metadata = { title: "Project milestones" };

export const dynamic = "force-dynamic";

export default async function PartnershipsProjectMilestones({ params }: PageProps<"/partnerships/projects/[id]">) {
  const user = await requirePageUser("PARTNERSHIPS");
  const { id } = await params;
  const project = await db.project.findUnique({
    where: { id },
    include: {
      operationsManager: { select: { name: true } },
      program: PROGRAM_SELECT,
      milestones: {
        orderBy: { sortOrder: "asc" },
        include: {
          _count: { select: { progressUpdates: true } },
          progressUpdates: { orderBy: { recordedAt: "desc" }, take: 1, select: { status: true } },
        },
      },
    },
  });
  if (!project) notFound();
  const readOnly = project.state === "ARCHIVED";
  const completed = project.milestones.filter((m) => m.progressUpdates[0]?.status === "COMPLETED").length;
  const atRisk = project.milestones.filter((m) => ["AT_RISK", "DELAYED"].includes(m.progressUpdates[0]?.status ?? "")).length;

  return (
    <AppShell user={user} width="default">
      <div className="space-y-5">
        <PageHeader
          back={{ href: "/partnerships/projects", label: "Projects" }}
          icon={<VerticalIcon vertical={project.program.vertical.slug} size="md" />}
          title={project.name}
          description={`${programLabel(project.program)} · ${project.location} · ${formatDate(project.startDate)} to ${formatDate(project.endDate)} · Operations Manager: ${project.operationsManager.name} · ${PROJECT_STATE_LABELS[project.state]}`}
        />

        {readOnly && (
          <Notice tone="warning" title="This project is archived">
            Its milestones are read-only. Restore the project from the Projects page to change them.
          </Notice>
        )}

        <section aria-labelledby="ms" className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card">
          <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 id="ms" className="text-sm font-semibold">
              Milestones ({project.milestones.length})
            </h2>
            {project.milestones.length > 0 && (
              <div className="sm:w-96">
                <ProgressBar completed={completed} total={project.milestones.length} atRisk={atRisk} muted={readOnly} />
              </div>
            )}
          </div>

          {project.milestones.length === 0 && (
            <p className="px-4 py-3 text-sm text-slate-600">
              No milestones yet. {readOnly ? "" : "Add the first one below, or import several from a spreadsheet."}
            </p>
          )}

          <ul className="divide-y divide-slate-100">
            {project.milestones.map((m) => {
              const updates = m._count.progressUpdates;
              const n = m.plannedActivities.length;
              return (
                <li key={m.id}>
                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-2.5 transition-colors hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
                      <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                        <p className="min-w-0 truncate text-sm font-medium text-slate-900 sm:flex-1" title={m.title}>
                          {m.title}
                        </p>
                        <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                          <StatusBadge status={m.progressUpdates[0]?.status ?? null} />
                          <span className="tabular-nums">Due {formatDate(m.plannedDueDate)}</span>
                          <span className="sm:w-24 sm:text-right">{n === 0 ? "No activities" : `${n} activit${n === 1 ? "y" : "ies"}`}</span>
                        </div>
                      </div>
                      <IconChevronDown size={16} className="shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true" />
                    </summary>
                    <div className="space-y-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3">
                      {readOnly ? (
                        <div className="space-y-1 text-sm">
                          {n === 0 ? (
                            <p className="text-muted-foreground">No planned activities.</p>
                          ) : (
                            <ol className="list-decimal space-y-0.5 pl-5">
                              {m.plannedActivities.map((a, i) => (
                                <li key={i}>{a}</li>
                              ))}
                            </ol>
                          )}
                        </div>
                      ) : (
                        <MilestoneForm
                          mode="edit"
                          milestoneId={m.id}
                          title={m.title}
                          plannedDueDate={dbDateKey(m.plannedDueDate)}
                          plannedActivities={m.plannedActivities}
                        />
                      )}
                      <p className="text-xs text-muted-foreground">
                        {updates} progress update{updates === 1 ? "" : "s"} recorded. Changes are kept in the audit log, and{" "}
                        {project.operationsManager.name} gets an in-app alert.
                        {!readOnly && updates > 0 ? " It has updates, so it can't be deleted." : ""}
                      </p>
                      {!readOnly && updates === 0 && (
                        <ConfirmAction
                          label="Delete milestone"
                          question={`Delete milestone "${m.title}"?`}
                          consequences={["It has no progress updates, so nothing else is affected.", "This can't be undone. A copy is kept in the audit log."]}
                          confirmLabel="Delete milestone"
                          url={`/api/milestones/${m.id}`}
                          method="DELETE"
                        />
                      )}
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>

          {!readOnly && (
            <details className="group/add border-t border-slate-100" open={project.milestones.length === 0}>
              <summary className="flex cursor-pointer list-none items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-brand-strong transition-colors hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
                <IconPlus size={16} />
                Add milestone
              </summary>
              <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3">
                <MilestoneForm mode="add" projectId={project.id} />
              </div>
            </details>
          )}
        </section>

        {!readOnly && (
          <Link href="/import?kind=milestones" className="inline-flex items-center gap-1.5 py-1 text-sm font-medium text-brand-strong hover:underline">
            <IconUpload size={16} />
            Import milestones from CSV
          </Link>
        )}
      </div>
    </AppShell>
  );
}
