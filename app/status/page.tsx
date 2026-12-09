// Status view (plan T9, workflow W4) for Partnerships and Leadership: the latest status of every
// milestone, with when and by whom it was recorded. Filters: vertical, program, donor and project (verticals plan,
// section 8); projects are compact accordions, most attention first (section 9).
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/access";
import { getMilestoneStatuses, needsAttention, summarise, type MilestoneStatusRow } from "@/lib/status";
import { getHierarchy, resolveHierarchyFilter } from "@/lib/hierarchy/hierarchy";
import { PROGRAM_SELECT } from "@/lib/hierarchy/types";
import { formatRelative } from "@/lib/freshness";
import { STATUS_LABELS } from "@/lib/validation/common";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { StatusFilters } from "@/components/status/status-filters";
import { ProjectAccordion } from "@/components/status/project-accordion";
import { ExpandAll } from "@/components/status/expand-all";
import { config } from "@/lib/config";
import { SummaryHero, SummaryTile, type TileTone } from "@/components/ui/summary-tile";
import {
  IconActivity, IconAlertCircle, IconAlertTriangle, IconCalendar, IconCheckCircle, IconClock, IconHelp, IconZap,
} from "@/components/ui/icons";

export const metadata = { title: "Project status" };

export const dynamic = "force-dynamic";

export default async function StatusPage({ searchParams }: PageProps<"/status">) {
  const user = await requirePageUser("PARTNERSHIPS", "VIEWER");
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 80) : "");
  const now = new Date();

  const [tree, projects, donors] = await Promise.all([
    getHierarchy(),
    db.project.findMany({
      where: { state: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, program: PROGRAM_SELECT, donors: { select: { donor: { select: { id: true, name: true } } } } },
    }),
    db.donor.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  // Section 8: URL values are slugs (vertical, program) and ids (donor, project). Unknown or contradictory
  // values are dropped, never guessed, and a short note says so.
  const h = resolveHierarchyFilter(tree, one(sp.vertical) || undefined, one(sp.program) || undefined);
  const donorId = donors.some((d) => d.id === one(sp.donor)) ? one(sp.donor) : "";
  const projectId = projects.some((p) => p.id === one(sp.project)) ? one(sp.project) : "";
  const ignored = h.ignored || (!!one(sp.donor) && !donorId) || (!!one(sp.project) && !projectId);
  const values = { vertical: h.vertical?.slug ?? "", program: h.program?.slug ?? "", donor: donorId, project: projectId };
  const filtered = Object.values(values).some(Boolean);

  const rows = await getMilestoneStatuses(
    { projectId: projectId || undefined, donorId: donorId || undefined, verticalId: h.vertical?.id, programId: h.program?.id },
    now,
  );

  const summary = summarise(rows);
  const donorsByProject = new Map(projects.map((p) => [p.id, p.donors.map((d) => d.donor.name)]));
  const recent = rows
    .filter((r) => r.latest)
    .sort((a, b) => b.latest!.recordedAt.getTime() - a.latest!.recordedAt.getTime())
    .slice(0, 3);

  const groups = new Map<string, MilestoneStatusRow[]>();
  for (const r of rows) groups.set(r.project.id, [...(groups.get(r.project.id) ?? []), r]);
  // Section 9: most attention first, then by name.
  const ordered = [...groups.values()].sort(
    (a, b) => b.filter(needsAttention).length - a.filter(needsAttention).length || a[0].project.name.localeCompare(b[0].project.name),
  );
  const scope = [h.program ? `${h.vertical!.name} › ${h.program.name}` : h.vertical?.name, donors.find((d) => d.id === donorId)?.name,
    projects.find((p) => p.id === projectId)?.name].filter(Boolean).join(" · ");

  return (
    <AppShell user={user} width="wide">
      <div className="space-y-5">
        <PageHeader
          icon={<IconActivity size={22} />}
          title="Project status"
          description="Straight from Operations Managers' updates. Every status shows when and by whom it was recorded."
        />

        <StatusFilters
          values={values}
          count={groups.size}
          donors={donors}
          verticals={tree.map((v) => ({ slug: v.slug, name: v.name, programs: v.programs.map((p) => ({ slug: p.slug, name: p.name })) }))}
          projects={projects.map((p) => ({ id: p.id, name: p.name, verticalSlug: p.program.vertical.slug, programSlug: p.program.slug, donorIds: p.donors.map((d) => d.donor.id) }))}
        />
        {(filtered || ignored) && (
          <p className="-mt-2 text-xs text-slate-500" aria-live="polite">
            {/* Decision D5: the summary and latest updates follow the filters; this says so. */}
            {filtered && <>Showing: <span className="font-medium text-slate-700">{scope}</span>. Summary and latest updates count these projects only.</>}
            {ignored && <span className="ml-1 text-amber-800">Some filters in the link weren&apos;t recognised and were ignored.</span>}
          </p>
        )}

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

        {rows.length === 0 ? (
          filtered ? (
            <EmptyState
              title="No projects match these filters"
              action={<Link href="/status" className="text-sm font-medium text-brand-strong underline underline-offset-4">Reset filters</Link>}
            >
              Try another vertical or program, or clear the donor filter. Projects with no milestones yet don&apos;t appear here.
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
                ? "Partnerships sets up projects and their milestones; each project's Operations Manager then records progress. Statuses appear here as soon as they're recorded."
                : "Partnerships adds each project's milestones. Statuses appear here as soon as they're recorded."}
            </EmptyState>
          )
        ) : (
          <section aria-labelledby="projects-title" className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="projects-title" className="text-sm font-semibold text-slate-900">
                {groups.size} project{groups.size === 1 ? "" : "s"}
                <span className="font-normal text-slate-500"> · most attention first</span>
              </h2>
              {groups.size > 1 && <ExpandAll target="status-projects" />}
            </div>
            <div id="status-projects" className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card">
              {ordered.map((items) => (
                <ProjectAccordion key={items[0].project.id} rows={items} donors={donorsByProject.get(items[0].project.id) ?? []} now={now}
                  defaultOpen={groups.size === 1} />
              ))}
            </div>
          </section>
        )}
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
