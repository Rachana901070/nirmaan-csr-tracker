// Ops home (plan T7, workflow W1): an Operations Manager's own milestones, phone-first.
// Overdue and due-soon milestones come first, completed ones are folded away at the bottom.
import { requirePageUser } from "@/lib/access";
import { getMilestoneStatuses, sortForOpsHome } from "@/lib/status";
import { AppHeader } from "@/components/app-header";
import { MilestoneCard } from "@/components/ops/milestone-card";
import { StatusBadge } from "@/components/status-badge";
import { formatDateTime } from "@/lib/freshness";

export const dynamic = "force-dynamic";

export default async function OpsHome({ searchParams }: PageProps<"/ops">) {
  const user = await requirePageUser("OPERATIONS_MANAGER");
  const now = new Date();
  const rows = sortForOpsHome(await getMilestoneStatuses({ operationsManagerId: user.id }, now));

  const open = rows.filter((r) => r.latest?.status !== "COMPLETED");
  const attention = open.filter((r) => r.freshness.isOverdue || r.freshness.isDueSoon);
  const later = open.filter((r) => !r.freshness.isOverdue && !r.freshness.isDueSoon);
  const completed = rows.filter((r) => r.latest?.status === "COMPLETED");
  const projectCount = new Set(rows.map((r) => r.project.id)).size;
  const { saved } = await searchParams;
  const justSaved = typeof saved === "string" ? rows.find((r) => r.milestone.id === saved) : undefined;

  return (
    <>
      <AppHeader user={user} />
      <main className="mx-auto w-full max-w-md space-y-6 px-4 py-5">
        <div>
          <h1 className="text-xl font-semibold">My milestones</h1>
          <p className="text-sm text-muted-foreground">
            {open.length} open across {projectCount} project{projectCount === 1 ? "" : "s"}. Tap one to record progress.
          </p>
        </div>

        {justSaved?.latest && (
          <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
            <p className="flex flex-wrap items-center gap-2 font-medium">
              Saved: {justSaved.milestone.title} <StatusBadge status={justSaved.latest.status} />
            </p>
            <p className="mt-1 text-xs">
              Recorded {formatDateTime(justSaved.latest.recordedAt)}. Partnerships can see it now; no email needed.
            </p>
          </div>
        )}

        {rows.length === 0 && (
          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
            No milestones yet. Once Partnerships assigns you a project, add its milestones here.
          </p>
        )}

        {attention.length > 0 && (
          <section className="space-y-3" aria-labelledby="attention">
            <h2 id="attention" className="text-sm font-semibold text-red-800">
              Needs attention ({attention.length})
            </h2>
            {attention.map((r) => (
              <MilestoneCard key={r.milestone.id} row={r} now={now} />
            ))}
          </section>
        )}

        {later.length > 0 && (
          <section className="space-y-3" aria-labelledby="upcoming">
            <h2 id="upcoming" className="text-sm font-semibold">
              Coming up ({later.length})
            </h2>
            {later.map((r) => (
              <MilestoneCard key={r.milestone.id} row={r} now={now} />
            ))}
          </section>
        )}

        {completed.length > 0 && (
          <details className="group rounded-xl border bg-slate-50 p-3">
            <summary className="cursor-pointer text-sm font-semibold">Completed ({completed.length})</summary>
            <div className="mt-3 space-y-3">
              {completed.map((r) => (
                <MilestoneCard key={r.milestone.id} row={r} now={now} />
              ))}
            </div>
          </details>
        )}
      </main>
    </>
  );
}