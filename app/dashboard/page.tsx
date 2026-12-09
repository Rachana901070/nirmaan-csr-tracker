// Leadership dashboard (Task 19d, E4, P2). Read-only, for Leadership and Partnerships.
// Every figure is calculated from recorded entries (lib/dashboard.ts) and shows its formula; trends compare
// with 30 days ago. Project health uses the provisional rule 19d-1, labelled as such on the page.
import Link from "next/link";
import { requirePageUser } from "@/lib/access";
import { FORMULAS, getDashboard, groupProjects, TREND_DAYS } from "@/lib/dashboard";
import { getHierarchy, resolveHierarchyFilter } from "@/lib/hierarchy/hierarchy";
import { DashboardFilters } from "@/components/dashboard/dashboard-filters";
import { config } from "@/lib/config";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { Notice } from "@/components/ui/notice";
import { EmptyState } from "@/components/ui/empty-state";
import { GroupTable, HealthBar, KpiTile, ProjectHealthList, WeeklyActivity } from "@/components/dashboard/dashboard-parts";
import { IconActivity, IconCalendar, IconCheckCircle, IconClock, IconGauge, IconPercent } from "@/components/ui/icons";

export const metadata = { title: "Dashboard" };

export const dynamic = "force-dynamic";

const card = "rounded-2xl border border-slate-200/70 bg-white p-5 shadow-card";
const show = (n: number | null, unit = "%") => (n === null ? "–" : `${n}${unit}`);
const diff = (a: number | null, b: number | null) => (a === null || b === null ? null : a - b);

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requirePageUser("VIEWER", "PARTNERSHIPS");
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v.slice(0, 80) : undefined);
  const tree = await getHierarchy();
  // D6: Vertical and Program filters (slugs in the URL; unknown values are ignored, never guessed).
  const h = resolveHierarchyFilter(tree, one(sp.vertical), one(sp.program));
  const filtered = !!h.vertical;
  const { current: c, previous: p, weeks } = await getDashboard(new Date(), { verticalId: h.vertical?.id, programId: h.program?.id });
  // "By vertical" table; once a vertical is chosen it breaks down by program instead.
  const groupBy = h.vertical ? "program" : "vertical";
  const groups = groupProjects(c.projects, groupBy);
  const scope = h.program ? `${h.vertical!.name} › ${h.program.name}` : h.vertical?.name;
  const activeWithMilestones = c.projects.length - c.healthCounts.NO_MILESTONES;

  return (
    <AppShell user={user} width="wide">
      <div className="space-y-5">
        <PageHeader
          icon={<IconGauge size={22} />}
          title="Dashboard"
          description={
            c.projects.length === 0
              ? "How active projects are doing, calculated from what Operations Managers record."
              : `How the ${c.projects.length} active project${c.projects.length === 1 ? " is" : "s are"} doing, calculated from what Operations Managers recorded. Changes compare with ${TREND_DAYS} days ago.`
          }
        />

        <DashboardFilters vertical={h.vertical?.slug ?? ""} program={h.program?.slug ?? ""}
          verticals={tree.map((v) => ({ slug: v.slug, name: v.name, programs: v.programs.map((x) => ({ slug: x.slug, name: x.name })) }))} />
        {(filtered || h.ignored) && (
          <p className="-mt-2 text-xs text-slate-500" aria-live="polite">
            {filtered && <>Showing: <span className="font-medium text-slate-700">{scope}</span>. Every figure below counts these projects only.</>}
            {h.ignored && <span className="ml-1 text-amber-800">Some filters in the link weren&apos;t recognised and were ignored.</span>}
          </p>
        )}

        {c.total === 0 && filtered ? (
          <EmptyState icon={<IconGauge size={24} />} title="No active projects with milestones here"
            action={<Link href="/dashboard" className="text-sm font-medium text-brand-strong underline underline-offset-4">Reset filters</Link>}>
            Try another vertical or program.
          </EmptyState>
        ) : c.total === 0 ? (
          <EmptyState
            icon={<IconGauge size={24} />}
            title={c.projects.length === 0 ? "No active projects yet" : "No milestones yet"}
            action={
              user.role === "PARTNERSHIPS" ? (
                <Link href="/partnerships/projects" className="text-sm font-medium text-brand-strong underline underline-offset-4">
                  {c.projects.length === 0 ? "Set up a project" : "Open Projects"}
                </Link>
              ) : undefined
            }
          >
            The figures appear once projects have milestones. Partnerships sets up projects, and each project&apos;s Operations Manager adds its
            milestones and records progress.
          </EmptyState>
        ) : (
        <>

        <Notice tone="info" title="Project health uses a provisional rule">
          Worst milestone wins: off track if any milestone is delayed or overdue; needs attention if any is at risk or has had no update in{" "}
          {config.staleDays}+ days. Nirmaan still needs to confirm this rule.
        </Notice>

        <section aria-labelledby="kpi-title" className="space-y-3">
          <h2 id="kpi-title" className="sr-only">Key figures</h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <KpiTile id="progress" icon={<IconPercent size={18} />} label="Milestones completed" value={show(c.progress)}
              delta={diff(c.progress, p.progress)} deltaUnit=" pts" goodWhen="up" formula={`${FORMULAS.progress} (${c.completed} of ${c.total})`}
              previousLabel={show(p.progress)} />
            <KpiTile id="ontrack" icon={<IconCheckCircle size={18} />} label="Projects on track" value={show(c.onTrackShare)}
              delta={diff(c.onTrackShare, p.onTrackShare)} deltaUnit=" pts" goodWhen="up"
              formula={`${FORMULAS.onTrack} (${c.healthCounts.ON_TRACK} of ${activeWithMilestones})`} previousLabel={show(p.onTrackShare)} />
            <KpiTile id="fresh" icon={<IconClock size={18} />} label={`Open milestones updated in ${config.staleDays} days`} value={show(c.freshShare)}
              delta={diff(c.freshShare, p.freshShare)} deltaUnit=" pts" goodWhen="up" formula={`${FORMULAS.fresh} (${c.fresh} of ${c.open})`}
              previousLabel={show(p.freshShare)} />
            <KpiTile id="overdue" icon={<IconCalendar size={18} />} label="Overdue milestones" value={String(c.overdue)}
              delta={c.overdue - p.overdue} goodWhen="down" formula={FORMULAS.overdue} previousLabel={String(p.overdue)} />
          </div>
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <section aria-labelledby="health-title" className={card}>
            <div className="mb-4 flex items-start justify-between gap-2">
              <div>
                <h2 id="health-title" className="font-semibold text-slate-900">Project health</h2>
                <p className="text-sm text-slate-600">
                  Off track: {c.healthCounts.OFF_TRACK} now, {p.healthCounts.OFF_TRACK} thirty days ago
                </p>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-900 ring-1 ring-inset ring-amber-200">Provisional rule</span>
            </div>
            <HealthBar counts={c.healthCounts} />
          </section>

          <section aria-labelledby="activity-title" className={card}>
            <div className="mb-4 flex items-start justify-between gap-2">
              <div>
                <h2 id="activity-title" className="flex items-center gap-2 font-semibold text-slate-900">
                  <IconActivity size={16} className="text-brand" />
                  Progress updates per week
                </h2>
                <p className="text-sm text-slate-600">
                  {c.updatesInWindow} in the last {TREND_DAYS} days, {p.updatesInWindow} in the {TREND_DAYS} days before
                </p>
              </div>
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600" title="Counted from saved entries">Recorded</span>
            </div>
            <WeeklyActivity weeks={weeks} />
          </section>
        </div>

        {!h.program && groups.length > 0 && (
          <section aria-labelledby="groups-title" className={card}>
            <div className="mb-3">
              <h2 id="groups-title" className="font-semibold text-slate-900">{groupBy === "vertical" ? "By vertical" : `${h.vertical!.name} by program`}</h2>
              <p className="text-sm text-slate-600">
                Active projects only. A project needs attention when its health is off track or needs attention. Select a row to filter.
              </p>
            </div>
            <GroupTable rows={groups} by={groupBy}
              hrefFor={(slug) => (groupBy === "vertical" ? `/dashboard?vertical=${slug}` : `/dashboard?vertical=${h.vertical!.slug}&program=${slug}`)} />
          </section>
        )}

        <section aria-labelledby="projects-title" className={card}>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="projects-title" className="font-semibold text-slate-900">Projects, most urgent first</h2>
              <p className="text-sm text-slate-600">Each label says which milestone caused it.</p>
            </div>
            <Link href={`/status${h.vertical ? `?vertical=${h.vertical.slug}${h.program ? `&program=${h.program.slug}` : ""}` : ""}`} className="text-sm font-medium text-brand-strong hover:underline">Open project status</Link>
          </div>
          <ProjectHealthList projects={c.projects} />
        </section>

        <p className="text-xs text-slate-500">
          Active projects only. Figures are recalculated each time you open this page; corrections count from the moment they were saved.
        </p>
        </>
        )}
      </div>
    </AppShell>
  );
}
