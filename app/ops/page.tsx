// Ops home (plan T7, workflow W1): an Operations Manager's own milestones, phone-first.
// Overdue, stale (T16) and due-soon milestones come first, completed ones are folded away at the bottom.
import { requirePageUser } from "@/lib/access";
import { getMilestoneStatuses, needsAttention, sortForOpsHome } from "@/lib/status";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { Notice } from "@/components/ui/notice";
import { EmptyState } from "@/components/ui/empty-state";
import { SummaryTile } from "@/components/ui/summary-tile";
import { ProgrammeIcon } from "@/components/ui/programme-icon";
import { IconAlertTriangle, IconCheckCircle, IconChevronDown, IconChevronRight, IconListChecks, IconUpload } from "@/components/ui/icons";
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
    select: { id: true, name: true, programme: true, _count: { select: { milestones: true } } },
  });
  const { saved } = await searchParams;
  const justSaved = typeof saved === "string" ? rows.find((r) => r.milestone.id === saved) : undefined;

  return (
    <AppShell user={user} width="default">
      <div className="space-y-6">
        <PageHeader
          icon={<IconListChecks size={22} />}
          title="My milestones"
          description={`${open.length} open across ${projectCount} project${projectCount === 1 ? "" : "s"}. Open one to record progress.`}
        />

        <div className="grid grid-cols-3 gap-3">
          <SummaryTile stackOnMobile icon={<IconListChecks size={18} />} tone="teal" label="Open" value={open.length} />
          <SummaryTile stackOnMobile icon={<IconAlertTriangle size={18} />} tone={attention.length ? "red" : "slate"} label="Need attention" value={attention.length} />
          <SummaryTile stackOnMobile icon={<IconCheckCircle size={18} />} tone="sky" label="Completed" value={completed.length} />
        </div>

        {justSaved?.latest && (
          <Notice
            tone="success"
            title={
              <span className="flex flex-wrap items-center gap-2">
                Saved: {justSaved.milestone.title} <StatusBadge status={justSaved.latest.status} />
              </span>
            }
          >
            Recorded {formatDateTime(justSaved.latest.recordedAt)}. Partnerships can see it now; no email needed.
          </Notice>
        )}

        {rows.length === 0 && (
          <EmptyState title="No milestones yet">Open a project below to add its milestones.</EmptyState>
        )}

        {attention.length > 0 && (
          <section className="space-y-3" aria-labelledby="attention">
            <h2 id="attention" className="flex items-center gap-2 text-sm font-semibold text-red-800">
              <IconAlertTriangle size={16} />
              Needs attention ({attention.length})
            </h2>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {attention.map((r) => (
                <MilestoneCard key={r.milestone.id} row={r} now={now} />
              ))}
            </div>
          </section>
        )}

        {later.length > 0 && (
          <section className="space-y-3" aria-labelledby="upcoming">
            <h2 id="upcoming" className="text-sm font-semibold">
              Coming up ({later.length})
            </h2>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {later.map((r) => (
                <MilestoneCard key={r.milestone.id} row={r} now={now} />
              ))}
            </div>
          </section>
        )}

        {completed.length > 0 && (
          <details className="group rounded-2xl border border-slate-200/70 bg-white p-3 shadow-card">
            <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-1 text-sm font-semibold [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2">
                <IconCheckCircle size={16} className="text-sky-700" />
                Completed ({completed.length})
              </span>
              <IconChevronDown size={16} className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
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
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card text-sm">
              {myProjects.map((p) => (
                <li key={p.id}>
                  <Link href={`/ops/projects/${p.id}`} className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-slate-50">
                    <span className="flex min-w-0 items-center gap-3">
                      <ProgrammeIcon programme={p.programme} size="sm" />
                      <span className="min-w-0 truncate font-medium">{p.name}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      {p._count.milestones} milestones <IconChevronRight size={14} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/import" className="inline-flex items-center gap-1.5 py-1 text-sm font-medium text-brand-strong hover:underline">
              <IconUpload size={16} />
              Import milestones from CSV
            </Link>
          </section>
        )}
      </div>
    </AppShell>
  );
}
