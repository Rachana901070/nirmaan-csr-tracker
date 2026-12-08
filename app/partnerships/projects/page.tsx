// Partnerships setup (plan T13, A14): create projects, assign the Operations Manager, link donors.
// R1 to R3 (8 Dec): edit details and state, delete a project with no progress updates, otherwise
// archive (and restore) it, edit or unlink donor links, and add donors (R2, create only).
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/access";
import { dbDateKey, formatDate } from "@/lib/freshness";
import { PROJECT_STATE_LABELS } from "@/lib/validation";
import { AppHeader } from "@/components/app-header";
import { NewProjectForm } from "@/components/setup/new-project-form";
import { NewDonorForm } from "@/components/setup/new-donor-form";
import { LinkDonorForm } from "@/components/setup/link-donor-form";
import { EditProjectForm } from "@/components/setup/edit-project-form";
import { DonorLinkRow } from "@/components/setup/donor-link-row";
import { ConfirmAction } from "@/components/removal/confirm-action";
import { DoneNotice } from "@/components/removal/notice";

export const dynamic = "force-dynamic";

export default async function ProjectsSetupPage({ searchParams }: PageProps<"/partnerships/projects">) {
  const user = await requirePageUser("PARTNERSHIPS");
  const { done } = await searchParams;
  const [projects, donors, opsManagers] = await Promise.all([
    db.project.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        operationsManager: { select: { name: true } },
        donors: { include: { donor: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } },
        milestones: { select: { _count: { select: { progressUpdates: true } } } },
      },
    }),
    db.donor.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.user.findMany({ where: { role: "OPERATIONS_MANAGER" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const rows = projects.map((p) => ({
    ...p,
    milestoneCount: p.milestones.length,
    updateCount: p.milestones.reduce((n, m) => n + m._count.progressUpdates, 0),
  }));
  const current = rows.filter((p) => p.state !== "ARCHIVED");
  const archived = rows.filter((p) => p.state === "ARCHIVED");

  return (
    <>
      <AppHeader user={user} active="/partnerships/projects" />
      <main className="mx-auto w-full max-w-5xl space-y-5 px-4 py-5">
        <div>
          <h1 className="text-xl font-semibold">Projects</h1>
          <p className="text-sm text-muted-foreground">
            Partnerships sets up projects and donor links. The assigned Operations Manager then adds the milestones.
          </p>
          <Link href="/import" className="inline-block py-1 text-sm underline underline-offset-4">
            Import projects from CSV ›
          </Link>
        </div>
        <DoneNotice done={done} />

        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div className="space-y-5">
            <NewProjectForm opsManagers={opsManagers} />
            <NewDonorForm />
          </div>
          <ul className="space-y-3">
            {current.length === 0 && <li className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">No projects yet.</li>}
            {current.map((p) => {
              const linked = new Set(p.donors.map((d) => d.donor.id));
              return (
                <li key={p.id} className="space-y-2 rounded-xl border bg-white p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 font-semibold break-words">{p.name}</p>
                      {p.state !== "ACTIVE" && (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-800">{PROJECT_STATE_LABELS[p.state]}</span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {p.programme} · {p.location}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(p.startDate)} to {formatDate(p.endDate)}
                    </p>
                    <p className="text-sm">
                      Operations Manager: {p.operationsManager.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {p.milestoneCount} milestones · {p.updateCount} progress updates
                      {p.milestoneCount === 0 ? " (the Operations Manager adds milestones)" : ""}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <p className="text-sm font-medium">Donors</p>
                    {p.donors.length === 0 ? (
                      <p className="text-sm text-muted-foreground">None yet. A donor update can&apos;t include this project until a donor is linked.</p>
                    ) : (
                      <ul className="space-y-2">
                        {p.donors.map((d) => (
                          <DonorLinkRow
                            key={d.id}
                            projectId={p.id}
                            projectName={p.name}
                            donorId={d.donor.id}
                            donorName={d.donor.name}
                            reportingFrequency={d.reportingFrequency}
                            nextUpdateDue={d.nextUpdateDue ? dbDateKey(d.nextUpdateDue) : ""}
                          />
                        ))}
                      </ul>
                    )}
                  </div>
                  <LinkDonorForm projectId={p.id} donors={donors.filter((d) => !linked.has(d.id))} />

                  <div className="flex flex-wrap items-start gap-x-4 gap-y-2 border-t pt-2">
                    <EditProjectForm
                      projectId={p.id}
                      opsManagers={opsManagers}
                      initial={{
                        name: p.name, programme: p.programme, location: p.location,
                        startDate: dbDateKey(p.startDate), endDate: dbDateKey(p.endDate),
                        operationsManagerId: p.operationsManagerId, state: p.state,
                      }}
                    />
                    {p.updateCount === 0 ? (
                      <ConfirmAction
                        label="Delete project"
                        question={`Delete project "${p.name}"?`}
                        consequences={[
                          `Its ${p.milestoneCount} milestone${p.milestoneCount === 1 ? "" : "s"} (none has progress updates) and ${p.donors.length} donor link${p.donors.length === 1 ? "" : "s"} are deleted with it.`,
                          "This can't be undone. A copy of the details is kept in the audit log.",
                        ]}
                        confirmLabel="Delete project"
                        url={`/api/projects/${p.id}`}
                        method="DELETE"
                        doneHref="/partnerships/projects?done=project-deleted"
                      />
                    ) : (
                      <ConfirmAction
                        tone="neutral"
                        label="Archive project"
                        question={`Archive project "${p.name}"?`}
                        consequences={[
                          `It has ${p.updateCount} progress update${p.updateCount === 1 ? "" : "s"}, so it is archived instead of deleted.`,
                          "It disappears from the Ops home, the status view, alerts and new donor updates, and becomes read-only.",
                          "Donor updates already generated or sent are unchanged. You can restore it at any time.",
                        ]}
                        confirmLabel="Archive project"
                        url={`/api/projects/${p.id}`}
                        method="PATCH"
                        payload={{ state: "ARCHIVED" }}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {archived.length > 0 && (
          <details className="rounded-xl border bg-slate-50 p-3">
            <summary className="cursor-pointer text-sm font-semibold">Archived projects ({archived.length})</summary>
            <ul className="mt-3 space-y-2">
              {archived.map((p) => (
                <li key={p.id} className="space-y-1 rounded-lg border bg-white p-3">
                  <p className="text-sm font-medium break-words">{p.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.operationsManager.name} · {p.milestoneCount} milestones · {p.updateCount} progress updates · read-only
                  </p>
                  <ConfirmAction
                    tone="neutral"
                    label="Restore"
                    question={`Restore "${p.name}" as an Active project?`}
                    consequences={["It shows again on the Ops home, the status view, alerts and new donor updates."]}
                    confirmLabel="Restore project"
                    url={`/api/projects/${p.id}`}
                    method="PATCH"
                    payload={{ state: "ACTIVE" }}
                  />
                </li>
              ))}
            </ul>
          </details>
        )}
      </main>
    </>
  );
}
