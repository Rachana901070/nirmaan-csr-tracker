// Partnerships setup (plan T13, A14; Task 18b R1 to R3; Task 18c page UX).
// Summary counts, search, filters, sort and 10 projects a page, all from the URL and the database query.
// Compact expandable rows (E1, replacing the 19a.2 card grid); each row opens to every existing action. Create forms open only when asked for.
import Link from "next/link";
import { db } from "@/lib/db";
import { getHierarchy, selectableHierarchy } from "@/lib/hierarchy/hierarchy";
import { requirePageUser } from "@/lib/access";
import { PAGE_SIZE, listProjects, parseProjectListParams, projectsHref, hasActiveFilters, type StateFilter } from "@/lib/projects-list";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { NewProjectForm } from "@/components/setup/new-project-form";
import { NewDonorForm } from "@/components/setup/new-donor-form";
import { DoneNotice } from "@/components/removal/notice";
import { Reveal } from "@/components/projects/reveal";
import { ProjectFilters } from "@/components/projects/project-filters";
import { ProjectRow } from "@/components/projects/project-row";
import { SummaryRow, SummaryTile, type TileTone } from "@/components/ui/summary-tile";
import { Pagination } from "@/components/ui/pagination";
import { EmptyState } from "@/components/ui/empty-state";
import { IconArchive, IconCheckCircle, IconFolder, IconLayers, IconSearch, IconUpload, IconZap } from "@/components/ui/icons";

const TILE_ICON: Record<string, React.ReactNode> = {
  Total: <IconLayers size={18} />,
  Active: <IconZap size={18} />,
  Completed: <IconCheckCircle size={18} />,
  Archived: <IconArchive size={18} />,
};
const TILE_TONE: Record<string, TileTone> = { Total: "teal", Active: "green", Completed: "sky", Archived: "slate" };

export const metadata = { title: "Projects" };

export const dynamic = "force-dynamic";

export default async function ProjectsSetupPage({ searchParams }: PageProps<"/partnerships/projects">) {
  const user = await requirePageUser("PARTNERSHIPS");
  const sp = await searchParams;
  const params = parseProjectListParams(sp);
  const [{ rows, total, page, pages, summary }, donors, opsManagers, tree] = await Promise.all([
    listProjects(params),
    db.donor.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.user.findMany({ where: { role: "OPERATIONS_MANAGER" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    getHierarchy(),
  ]);
  const view = { ...params, page };
  const filtered = hasActiveFilters(params);
  const tiles: { label: string; value: number; state: StateFilter }[] = [
    { label: "Total", value: summary.total, state: "all" },
    { label: "Active", value: summary.active, state: "ACTIVE" },
    { label: "Completed", value: summary.completed, state: "COMPLETED" },
    { label: "Archived", value: summary.archived, state: "ARCHIVED" },
  ];
  const first = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const last = Math.min(page * PAGE_SIZE, total);

  return (
    <AppShell user={user} width="wide">
      <div className="space-y-4">
        <PageHeader
          icon={<IconFolder size={22} />}
          title="Projects"
          description="Set up projects, donor links and each project's milestones. The assigned Operations Manager records progress."
        />
        <DoneNotice done={sp.done} />

        <SummaryRow label="Project counts" hero={{ icon: <IconFolder size={24} />, title: "Summary", subtitle: "Project portfolio at a glance" }}>
          {tiles.map((t) => (
            <SummaryTile key={t.label} href={projectsHref({ ...view, state: t.state, page: 1 })} active={params.state === t.state}
              icon={TILE_ICON[t.label]} tone={TILE_TONE[t.label]} label={t.label === "Total" ? "Projects" : t.label} value={t.value} />
          ))}
        </SummaryRow>
        {summary.onHold > 0 && <p className="text-xs text-muted-foreground">{summary.onHold} on hold (included in Projects).</p>}

        <div className="flex flex-wrap items-center gap-2">
          <Reveal label="+ New project" title="New project" variant="primary">
            <NewProjectForm opsManagers={opsManagers} tree={selectableHierarchy(tree)} />
          </Reveal>
          <Reveal label="+ Add donor" title="Add a donor">
            <NewDonorForm />
          </Reveal>
          <Link href="/import" className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-brand-strong hover:underline">
            <IconUpload size={16} />
            Import from CSV
          </Link>
        </div>

        <ProjectFilters params={view} donors={donors} opsManagers={opsManagers}
          verticals={tree.map((v) => ({ slug: v.slug, name: v.name, programs: v.programs.map((x) => ({ slug: x.slug, name: x.name })) }))} />

        <p className={summary.total === 0 ? "sr-only" : "text-sm text-slate-600"} aria-live="polite">
          {total === 0 ? (summary.total === 0 ? "No projects yet." : "No projects match.") : `Showing ${first}–${last} of ${total} project${total === 1 ? "" : "s"}${filtered ? " matching your filters" : ""}.`}
          {rows.length > 0 && <span className="text-slate-500"> Select a project to see its details and actions.</span>}
        </p>

        {rows.length === 0 ? (
          summary.total === 0 ? (
            <EmptyState title="No projects yet" icon={<IconFolder size={24} />}
              action={<Link href="/import" className="text-sm font-medium text-brand-strong underline underline-offset-4">Import from CSV</Link>}>
              Use <strong>New project</strong> above, or import several at once.
            </EmptyState>
          ) : (
            <EmptyState title="No projects match these filters" icon={<IconSearch size={24} />}
              action={
                <Link href={projectsHref({ ...view, q: "", vertical: "", program: "", state: "current", donor: "", ops: "", page: 1 })} className="text-sm font-medium text-brand-strong underline underline-offset-4">
                  Clear filters
                </Link>
              } />
          )
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card">
            {/* Column labels for the compact rows (E1); hidden on small screens where each row stacks. */}
            <div aria-hidden="true" className="hidden grid-cols-[1rem_minmax(0,1fr)_minmax(0,13rem)_11rem_5.5rem] gap-x-3 border-b border-slate-200 bg-slate-50/70 px-4 py-2 text-[11px] font-medium uppercase tracking-wide text-slate-500 md:grid">
              <span />
              <span>Project</span>
              <span>Location</span>
              <span>Milestones completed</span>
              <span className="text-right">State</span>
            </div>
            <ul className="divide-y divide-slate-100" aria-label="Projects">
              {rows.map((p) => (
                <ProjectRow key={p.id} p={p} donors={donors} opsManagers={opsManagers} tree={tree} hrefAfter={(done) => projectsHref(view, { done })} />
              ))}
            </ul>
          </div>
        )}

        {pages > 1 && (
          <div className="space-y-2 pt-2">
            <Pagination page={page} pages={pages} href={(n) => projectsHref(view, { page: n })} />
            <p className="text-center text-xs text-slate-500">Page {page} of {pages}</p>
          </div>
        )}
      </div>
    </AppShell>
  );
}
