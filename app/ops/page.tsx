// Ops home (plan T7, workflow W1): an Operations Manager's own milestones, phone-first.
// Overdue and due-soon milestones come first, completed ones are folded away at the bottom.
import { requirePageUser } from "@/lib/access";
import { getMilestoneStatuses, needsAttention, sortForOpsHome } from "@/lib/status";
import { AppHeader } from "@/components/app-header";
import { MilestoneCard } from "@/components/ops/milestone-card";
import { StatusBadge } from "@/components/status-badge";
import { formatDateTime } from "@/lib/freshness";
import Link from "next/link";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function OpsHome({ searchParams }: PageProps<"/ops">) {
  const user = await requirePageUser("OPERATIONS_MANAGER");
  const now = new Date();
  const rows = sortForOpsHome(await getMilestoneStatuses({ operationsManagerId: user.id }, now));

  const open = rows.filter((r) => r.latest?.status !== "COMPLETED");
  const attention = open.filter(needsAttention);
  const later = open.filter((r) => !needsAttention(r));
  const completed = rows.filter((r) => r.latest?.status === "COMPLETED");
  const projectCount = new Set(rows.map((r) => r.project.id)).size;
  const myProjects = await db.project.findMany({
    where: { operationsManagerId: user.id, state: { not: "ARCHIVED" } }, // R1: archived projects are hidden
    orderBy: { name: "asc" },
    select: { id: true, name: true, _count: { select: { milestones: true } } },
  });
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
            No milestones yet. Open a project below to add its milestones.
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
        {myProjects.length > 0 && (
          <section className="space-y-2" aria-labelledby="manage">
            <h2 id="manage" className="text-sm font-semibold">
              Manage milestones
            </h2>
            <ul className="divide-y rounded-xl border bg-white text-sm">
              {myProjects.map((p) => (
                <li key={p.id}>
                  <Link href={`/ops/projects/${p.id}`} className="flex items-center justify-between gap-2 px-4 py-3">
                    <span className="min-w-0 truncate">{p.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{p._count.milestones} milestones ›</span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/import" className="inline-block text-sm font-medium underline underline-offset-4">
              Import milestones from CSV ›
            </Link>
          </section>
        )}
      </main>
    </>
  );
}
