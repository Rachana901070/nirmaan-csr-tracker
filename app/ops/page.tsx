// Ops home (plan T7, workflow W1): an Operations Manager's own milestones, phone-first.
// My milestones redesign (layout A): a compact figure strip, one always-open "Needs attention" list across projects,
// then one fold-out card per project with its milestones as compact rows. Order comes from sortForOpsHome.
// Operations Managers record progress only; Partnerships define milestones (decision A14 change), so no manage links.
// E3: a Quick voice update strip under the figures (hidden when AI or voice is switched off).
import { requirePageUser } from "@/lib/access";
import { getMilestoneStatuses, needsAttention, sortForOpsHome } from "@/lib/status";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { Notice } from "@/components/ui/notice";
import { EmptyState } from "@/components/ui/empty-state";
import { VerticalIcon } from "@/components/ui/vertical-icon";
import { IconAlertTriangle, IconCheckCircle, IconListChecks } from "@/components/ui/icons";
import { MilestoneRow } from "@/components/ops/milestone-row";
import { ProjectGroup } from "@/components/ops/project-group";
import { StatusBadge } from "@/components/status-badge";
import { formatDateTime } from "@/lib/freshness";
import { db } from "@/lib/db";
import { PROGRAM_SELECT } from "@/lib/hierarchy/types";
import { config } from "@/lib/config";
import { STATUS_LABELS } from "@/lib/validation/common";
import { QuickVoiceUpdate } from "@/components/voice/quick-voice-update";
import type { PickerGroup } from "@/components/voice/manual-picker";

export const metadata = { title: "My milestones" };

export const dynamic = "force-dynamic";

const STATE_LABEL = { ON_HOLD: "On hold", COMPLETED: "Completed" } as const;

export default async function OpsHome({ searchParams }: PageProps<"/ops">) {
  const user = await requirePageUser("OPERATIONS_MANAGER");
  const now = new Date();
  const rows = sortForOpsHome(await getMilestoneStatuses({ operationsManagerId: user.id }, now));

  const open = rows.filter((r) => r.latest?.status !== "COMPLETED");
  const attention = open.filter(needsAttention);
  const completed = rows.filter((r) => r.latest?.status === "COMPLETED");
  const projectCount = new Set(rows.map((r) => r.project.id)).size;
  const myProjects = await db.project.findMany({
    where: { operationsManagerId: user.id, state: { not: "ARCHIVED" } }, // R1: archived projects are hidden
    orderBy: { name: "asc" },
    select: { id: true, name: true, program: PROGRAM_SELECT, state: true, _count: { select: { milestones: true } } },
  });
  // Milestone rows cover active projects only (as before); on-hold and completed projects keep their manage link.
  const activeProjects = myProjects.filter((p) => p.state === "ACTIVE");
  const otherProjects = myProjects.filter((p) => p.state !== "ACTIVE");
  // E3: the milestones a voice note may go to, for "Choose by hand" (rows already cover active projects only).
  const pickerGroups: PickerGroup[] = activeProjects
    .map((p) => ({
      projectId: p.id,
      projectName: p.name,
      milestones: rows.filter((r) => r.project.id === p.id).map((r) => ({ id: r.milestone.id, title: r.milestone.title, status: r.latest ? STATUS_LABELS[r.latest.status] : "No update yet" })),
    }))
    .filter((g) => g.milestones.length > 0);
  const showVoice = config.ai.enabled && config.voice.enabled && pickerGroups.length > 0;
  const { saved } = await searchParams;
  const justSaved = typeof saved === "string" ? rows.find((r) => r.milestone.id === saved) : undefined;
  const figures = [
    { label: "Open", value: open.length, icon: <IconListChecks size={16} className="text-brand" />, tone: "text-slate-900" },
    {
      label: "Need attention",
      value: attention.length,
      icon: <IconAlertTriangle size={16} className={attention.length ? "text-red-600" : "text-slate-400"} />,
      tone: attention.length ? "text-red-700" : "text-slate-900",
    },
    { label: "Completed", value: completed.length, icon: <IconCheckCircle size={16} className="text-sky-700" />, tone: "text-slate-900" },
  ];

  return (
    <AppShell user={user} width="default">
      <div className="space-y-5">
        <PageHeader
          icon={<IconListChecks size={22} />}
          title="My milestones"
          description={
            myProjects.length === 0
              ? "Your projects and their milestones will appear here."
              : rows.length === 0
                ? `${myProjects.length} project${myProjects.length === 1 ? "" : "s"} assigned to you, with no milestones yet.`
                : `${open.length} open across ${projectCount} project${projectCount === 1 ? "" : "s"}. Open one to record progress.`
          }
        />

        <dl className="grid grid-cols-3 divide-x divide-slate-100 rounded-2xl border border-slate-200/70 bg-white shadow-card">
          {figures.map((f) => (
            <div key={f.label} className="flex flex-col-reverse items-start gap-0.5 px-3 py-2.5 sm:flex-row-reverse sm:items-center sm:justify-end sm:gap-2.5 sm:px-4">
              <dt className="text-xs text-slate-600 sm:text-sm">{f.label}</dt>
              <dd className={`text-xl font-bold tabular-nums ${f.tone}`}>{f.value}</dd>
              <span className="hidden sm:inline" aria-hidden="true">{f.icon}</span>
            </div>
          ))}
        </dl>

        {showVoice && <QuickVoiceUpdate maxSeconds={config.voice.maxSeconds} groups={pickerGroups} />}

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

        {rows.length === 0 &&
          (myProjects.length === 0 ? (
            <EmptyState title="No projects assigned to you yet">
              Partnerships assigns each project to its Operations Manager and sets its milestones. Once a project is assigned to you, it appears here and you record progress against it.
            </EmptyState>
          ) : (
            <EmptyState title="No milestones yet">Partnerships adds the milestones for your projects. They will appear here, grouped by project.</EmptyState>
          ))}

        {rows.length > 0 && (
          <section aria-labelledby="attention" className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card">
            <h2 id="attention" className="flex flex-wrap items-center gap-x-2 gap-y-0.5 border-b border-slate-100 px-4 py-2.5 text-sm font-semibold text-red-800">
              <IconAlertTriangle size={16} />
              Needs attention ({attention.length})
              <span className="w-full text-xs font-normal text-slate-500 sm:ml-auto sm:w-auto">Overdue, due within 7 days, no update in 14+ days, or marked at risk or delayed</span>
            </h2>
            {attention.length > 0 ? (
              <ul className="divide-y divide-slate-100">
                {attention.map((r) => (
                  <MilestoneRow key={r.milestone.id} row={r} now={now} showProject />
                ))}
              </ul>
            ) : (
              <p className="px-4 py-3 text-sm text-slate-600">Nothing overdue, due soon, going stale or at risk.</p>
            )}
          </section>
        )}

        {activeProjects.length > 0 && (
          <section aria-labelledby="projects" className="space-y-2">
            <h2 id="projects" className="text-sm font-semibold">
              My projects ({activeProjects.length})
            </h2>
            {activeProjects.map((p) => {
              const projectRows = rows.filter((r) => r.project.id === p.id);
              // Folded by default; open when it's the only project, or it holds the milestone just saved.
              const defaultOpen = activeProjects.length === 1 || justSaved?.project.id === p.id;
              return <ProjectGroup key={p.id} project={p} rows={projectRows} now={now} defaultOpen={defaultOpen} />;
            })}
          </section>
        )}

        {otherProjects.length > 0 && (
          <section className="space-y-2" aria-labelledby="other-projects">
            <h2 id="other-projects" className="text-sm font-semibold">
              On hold or completed ({otherProjects.length})
            </h2>
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/70 bg-white text-sm shadow-card">
              {otherProjects.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="flex min-w-0 items-center gap-3">
                    <VerticalIcon vertical={p.program.vertical.slug} size="sm" />
                    <span className="min-w-0 truncate font-medium">{p.name}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {STATE_LABEL[p.state as keyof typeof STATE_LABEL]} · {p._count.milestones} milestones
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </AppShell>
  );
}
