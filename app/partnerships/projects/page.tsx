// Partnerships setup (plan T13, A14; Task 18b R1 to R3; Task 18c page UX).
// Summary counts, search, filters, sort and 10 projects a page, all from the URL and the database query.
// Compact cards expand to the existing actions. Create forms open only when asked for.
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/access";
import { PAGE_SIZE, listProjects, parseProjectListParams, projectsHref, hasActiveFilters, type StateFilter } from "@/lib/projects-list";
import { AppHeader } from "@/components/app-header";
import { NewProjectForm } from "@/components/setup/new-project-form";
import { NewDonorForm } from "@/components/setup/new-donor-form";
import { DoneNotice } from "@/components/removal/notice";
import { Reveal } from "@/components/projects/reveal";
import { ProjectFilters } from "@/components/projects/project-filters";
import { ProjectCard } from "@/components/projects/project-card";

export const dynamic = "force-dynamic";

export default async function ProjectsSetupPage({ searchParams }: PageProps<"/partnerships/projects">) {
  const user = await requirePageUser("PARTNERSHIPS");
  const sp = await searchParams;
  const params = parseProjectListParams(sp);
  const [{ rows, total, page, pages, summary }, donors, opsManagers] = await Promise.all([
    listProjects(params),
    db.donor.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.user.findMany({ where: { role: "OPERATIONS_MANAGER" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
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
    <>
      <AppHeader user={user} active="/partnerships/projects" />
      <main className="mx-auto w-full max-w-3xl space-y-4 px-4 py-5">
        <div>
          <h1 className="text-xl font-semibold">Projects</h1>
          <p className="text-sm text-muted-foreground">
            Partnerships sets up projects and donor links. The assigned Operations Manager then adds the milestones.
          </p>
        </div>
        <DoneNotice done={sp.done} />

        <nav aria-label="Project counts" className="grid grid-cols-4 gap-2">
          {tiles.map((t) => (
            <Link key={t.label} href={projectsHref({ ...view, state: t.state, page: 1 })}
              aria-current={params.state === t.state ? "true" : undefined}
              className={`rounded-xl border bg-white p-2 text-center hover:bg-slate-50 ${params.state === t.state ? "border-slate-900" : ""}`}>
              <span className="block text-lg font-semibold">{t.value}</span>
              <span className="block text-xs text-muted-foreground">{t.label}</span>
            </Link>
          ))}
        </nav>
        {summary.onHold > 0 && <p className="text-xs text-muted-foreground">{summary.onHold} on hold (included in Total).</p>}

        <div className="flex flex-wrap items-center gap-2">
          <Reveal label="+ New project" title="New project">
            <NewProjectForm opsManagers={opsManagers} />
          </Reveal>
          <Reveal label="+ Add donor" title="Add a donor">
            <NewDonorForm />
          </Reveal>
          <Link href="/import" className="ml-auto py-2 text-sm underline underline-offset-4">Import from CSV ›</Link>
        </div>

        <ProjectFilters params={view} donors={donors} opsManagers={opsManagers} />

        <p className="text-sm text-muted-foreground" aria-live="polite">
          {total === 0 ? "No projects match." : `Showing ${first}–${last} of ${total} project${total === 1 ? "" : "s"}${filtered ? " matching your filters" : ""}.`}
        </p>

        {rows.length === 0 ? (
          <div className="rounded-xl border border-dashed p-5 text-center text-sm">
            {summary.total === 0 ? (
              <p>No projects yet. Use <strong>+ New project</strong> or <Link href="/import" className="underline underline-offset-4">import from CSV</Link>.</p>
            ) : (
              <>
                <p>No projects match these filters.</p>
                <Link href={projectsHref({ ...view, q: "", state: "current", donor: "", ops: "", page: 1 })} className="mt-1 inline-block py-1 underline underline-offset-4">
                  Clear filters
                </Link>
              </>
            )}
          </div>
        ) : (
          <ul className="space-y-2">
            {rows.map((p) => (
              <ProjectCard key={p.id} p={p} donors={donors} opsManagers={opsManagers} hrefAfter={(done) => projectsHref(view, { done })} />
            ))}
          </ul>
        )}

        {pages > 1 && (
          <nav aria-label="Pages" className="flex items-center justify-between gap-2 text-sm">
            {page > 1 ? (
              <Link href={projectsHref(view, { page: page - 1 })} className="rounded-lg border bg-white px-3 py-2 hover:bg-slate-50">‹ Previous</Link>
            ) : <span />}
            <span className="text-muted-foreground">Page {page} of {pages}</span>
            {page < pages ? (
              <Link href={projectsHref(view, { page: page + 1 })} className="rounded-lg border bg-white px-3 py-2 hover:bg-slate-50">Next ›</Link>
            ) : <span />}
          </nav>
        )}
      </main>
    </>
  );
}
