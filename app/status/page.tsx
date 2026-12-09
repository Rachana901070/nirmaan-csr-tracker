// Status view (plan T9, workflow W4) for Partnerships and Leadership: the latest status of every
// milestone, with when and by whom it was recorded. Filters: donor and project.
import { Suspense } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/access";
import { getMilestoneStatuses, summarise, type MilestoneStatusRow } from "@/lib/status";
import { formatDate, formatDateTime, formatDue, formatRelative } from "@/lib/freshness";
import { STATUS_LABELS } from "@/lib/validation/common";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { EvidenceGallery } from "@/components/evidence/evidence-gallery";
import { PlannedActivities } from "@/components/milestones/planned-activities";
import { StatusFilters } from "@/components/status/status-filters";
import { FreshnessFlags } from "@/components/freshness-flags";
import { config } from "@/lib/config";
import { SummaryHero, SummaryTile, type TileTone } from "@/components/ui/summary-tile";
import { ProgressBar } from "@/components/ui/progress-bar";
import { ProgrammeIcon } from "@/components/ui/programme-icon";
import {
  IconActivity, IconAlertCircle, IconAlertTriangle, IconCalendar, IconCheckCircle, IconChevronRight, IconClock, IconHelp, IconZap,
} from "@/components/ui/icons";

export const metadata = { title: "Project status" };

export const dynamic = "force-dynamic";

export default async function StatusPage({ searchParams }: PageProps<"/status">) {
  const user = await requirePageUser("PARTNERSHIPS", "VIEWER");
  const sp = await searchParams;
  const projectId = typeof sp.project === "string" ? sp.project : undefined;
  const donorId = typeof sp.donor === "string" ? sp.donor : undefined;
  const now = new Date();

  const [rows, projects, donors] = await Promise.all([
    getMilestoneStatuses({ projectId, donorId }, now),
    db.project.findMany({
      where: { state: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, donors: { select: { donor: { select: { name: true } } } } },
    }),
    db.donor.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  const summary = summarise(rows);
  const donorsByProject = new Map(projects.map((p) => [p.id, p.donors.map((d) => d.donor.name)]));
  const recent = rows
    .filter((r) => r.latest)
    .sort((a, b) => b.latest!.recordedAt.getTime() - a.latest!.recordedAt.getTime())
    .slice(0, 3);

  const groups = new Map<string, MilestoneStatusRow[]>();
  for (const r of rows) groups.set(r.project.id, [...(groups.get(r.project.id) ?? []), r]);

  return (
    <AppShell user={user} width="wide">
      <div className="space-y-5">
        <PageHeader
          icon={<IconActivity size={22} />}
          title="Project status"
          description="Straight from Operations Managers' updates. Every status shows when and by whom it was recorded."
        />

        <Suspense>
          <StatusFilters projects={projects.map(({ id, name }) => ({ id, name }))} donors={donors} />
        </Suspense>

        <SummaryBar summary={summary} />

        {recent.length > 0 && (
          <section aria-labelledby="recent" className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-card">
            <h2 id="recent" className="flex items-center gap-2 text-sm font-semibold">
              <IconActivity size={16} className="text-brand" />
              Latest updates
            </h2>
            <ul className="mt-2 space-y-2">
              {recent.map((r) => (
                <li key={r.latest!.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <StatusBadge status={r.latest!.status} />
                  <span className="font-medium">{r.milestone.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {r.project.name} · {formatRelative(r.latest!.recordedAt, now)} by {r.latest!.recordedByName}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {rows.length === 0 &&
          (projectId || donorId ? (
            <EmptyState
              title="No milestones match these filters"
              action={<Link href="/status" className="text-sm font-medium text-brand-strong underline underline-offset-4">Clear filters</Link>}
            >
              This donor may not fund that project, or the project has no milestones yet.
            </EmptyState>
          ) : (
            <EmptyState
              title={projects.length === 0 ? "No active projects yet" : "No milestones yet"}
              action={
                user.role === "PARTNERSHIPS" ? (
                  <Link href="/partnerships/projects" className="text-sm font-medium text-brand-strong underline underline-offset-4">
                    {projects.length === 0 ? "Set up a project" : "Open Projects"}
                  </Link>
                ) : undefined
              }
            >
              {projects.length === 0
                ? "Partnerships sets up projects; each project's Operations Manager then adds milestones and records progress. Statuses appear here as soon as they're recorded."
                : "Each project's Operations Manager adds its milestones. Statuses appear here as soon as they're recorded."}
            </EmptyState>
          ))}

        {[...groups.values()].map((items) => {
          const p = items[0].project;
          return (
            <section key={p.id} className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card" aria-label={p.name}>
              <div className="grid gap-4 border-b border-slate-100 bg-gradient-to-r from-brand-soft/40 to-white px-4 py-4 md:grid-cols-[minmax(0,1fr)_16rem] md:items-center">
                <div className="flex min-w-0 items-start gap-3">
                  <ProgrammeIcon programme={p.programme} />
                  <div className="min-w-0">
                    <h2 className="font-semibold text-slate-900">{p.name}</h2>
                    <p className="text-xs text-slate-600">
                      {p.programme} · {p.location} · Operations Manager: {p.operationsManagerName}
                    </p>
                    <p className="text-xs text-slate-600">Donors: {(donorsByProject.get(p.id) ?? []).join(", ") || "none linked"}</p>
                  </div>
                </div>
                <ProgressBar
                  completed={items.filter((r) => r.latest?.status === "COMPLETED").length}
                  total={items.length}
                  atRisk={items.filter((r) => r.latest?.status === "AT_RISK" || r.latest?.status === "DELAYED").length}
                />
              </div>
              <ul className="divide-y">
                {items.map((r) => (
                  <MilestoneRow key={r.milestone.id} row={r} now={now} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </AppShell>
  );
}

function SummaryBar({ summary }: { summary: ReturnType<typeof summarise> }) {
  // Recorded counts of milestones by their latest status, plus the two freshness rules (overdue, stale).
  const items: { label: string; value: number; tone: TileTone; icon: React.ReactNode }[] = [
    { label: STATUS_LABELS.DELAYED, value: summary.DELAYED, tone: "red", icon: <IconAlertCircle size={18} /> },
    { label: STATUS_LABELS.AT_RISK, value: summary.AT_RISK, tone: "amber", icon: <IconAlertTriangle size={18} /> },
    { label: "Overdue", value: summary.overdue, tone: "red", icon: <IconCalendar size={18} /> },
    { label: `No update in ${config.staleDays}+ days`, value: summary.stale, tone: "orange", icon: <IconClock size={18} /> },
    { label: STATUS_LABELS.ON_TRACK, value: summary.ON_TRACK, tone: "green", icon: <IconZap size={18} /> },
    { label: STATUS_LABELS.COMPLETED, value: summary.COMPLETED, tone: "sky", icon: <IconCheckCircle size={18} /> },
    { label: "No update yet", value: summary.NO_UPDATE, tone: "slate", icon: <IconHelp size={18} /> },
  ];
  return (
    <section aria-labelledby="summary-title" className="space-y-2">
      <h2 id="summary-title" className="sr-only">
        Milestones by status
      </h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="col-span-2 hidden sm:col-span-4 sm:block lg:col-span-1">
          <SummaryHero icon={<IconActivity size={24} />} title="Summary" subtitle="Milestones by latest status" />
        </div>
        {items.map((i) => (
          <div key={i.label} className="flex flex-col">
            <dt className="sr-only">{i.label}</dt>
            <dd className="flex-1">
              <SummaryTile icon={i.icon} label={i.label} value={i.value} tone={i.tone} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function MilestoneRow({ row, now }: { row: MilestoneStatusRow; now: Date }) {
  const { milestone, latest, freshness } = row;
  const completed = latest?.status === "COMPLETED";
  return (
    <li className={`space-y-1 px-4 py-3.5 transition-colors hover:bg-slate-50/60 ${freshness.isOverdue ? "border-l-4 border-l-red-600" : freshness.isStale ? "border-l-4 border-l-orange-400" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 font-medium break-words">{milestone.title}</p>
        <StatusBadge status={latest?.status ?? null} />
      </div>
      <FreshnessFlags freshness={freshness} />
      <p className={`text-xs ${freshness.isOverdue ? "font-medium text-red-700" : "text-slate-600"}`}>
        Planned {formatDate(milestone.plannedDueDate)}
        {!completed && ` · ${formatDue(freshness)}`}
        {latest?.expectedCompletionDate && ` · expected ${formatDate(latest.expectedCompletionDate)}`}
      </p>
      {latest ? (
        <>
          <p className="text-sm text-slate-800 break-words">{latest.note}</p>
          <p className="text-xs text-muted-foreground">
            {formatDateTime(latest.recordedAt)} ({formatRelative(latest.recordedAt, now)}) · {latest.recordedByName}
            {latest.isCorrection ? " · correction" : ""}
          </p>
          {/* Status view is for Partnerships and Leadership, who may both see photos (19e-1). */}
          {latest.evidence.length > 0 && (
            <div className="pt-1">
              <EvidenceGallery items={latest.evidence} />
            </div>
          )}
        </>
      ) : (
        <p className="text-xs text-muted-foreground">No update yet</p>
      )}
      {/* Decision ms-6: Partnerships and Leadership see the plan too, folded and read-only. */}
      <PlannedActivities items={milestone.plannedActivities} variant="folded" />
      <Link href={`/milestones/${milestone.id}/history`} className="inline-flex items-center gap-0.5 py-1 text-xs font-medium text-brand-strong hover:underline">
        History <IconChevronRight size={14} />
      </Link>
    </li>
  );
}
