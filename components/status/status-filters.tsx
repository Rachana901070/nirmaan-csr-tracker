"use client";

// Project status filters (verticals plan, section 8): Vertical → Program → Donor → Project.
// Options depend on each other, and changing a parent clears any child that no longer fits.
// Every change updates the URL (?vertical=&program=&donor=&project=), so a view can be bookmarked or shared,
// and the server does the filtering. On small screens the filters fold behind a "Filters" button.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FilterBox, filterSelectClass } from "@/components/ui/filter-box";
import { IconChevronDown, IconSliders, IconXCircle } from "@/components/ui/icons";

type Vertical = { slug: string; name: string; programs: { slug: string; name: string }[] };
type Project = { id: string; name: string; verticalSlug: string; programSlug: string; donorIds: string[] };
export type StatusFilterValues = { vertical: string; program: string; donor: string; project: string };

export function StatusFilters({
  values, verticals, donors, projects, count,
}: {
  values: StatusFilterValues;
  verticals: Vertical[];
  donors: { id: string; name: string }[];
  projects: Project[];
  /** Matching projects, shown in the mobile panel. */
  count: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);

  const vertical = verticals.find((v) => v.slug === values.vertical);
  const programs = vertical
    ? vertical.programs.map((p) => ({ ...p, verticalSlug: vertical.slug }))
    : verticals.flatMap((v) => v.programs.map((p) => ({ ...p, verticalSlug: v.slug })));
  const fits = (p: Project, f: StatusFilterValues) =>
    (!f.vertical || p.verticalSlug === f.vertical) && (!f.program || p.programSlug === f.program) && (!f.donor || p.donorIds.includes(f.donor));
  const projectOptions = projects.filter((p) => fits(p, { ...values, project: "" }));
  const active = Object.values(values).filter(Boolean).length;

  function go(next: StatusFilterValues) {
    // Drop children that no longer fit their parents.
    const v = verticals.find((x) => x.slug === next.vertical);
    if (next.program && v && !v.programs.some((p) => p.slug === next.program)) next.program = "";
    const proj = projects.find((p) => p.id === next.project);
    if (proj && !fits(proj, { ...next, project: "" })) next.project = "";
    const sp = new URLSearchParams();
    for (const k of ["vertical", "program", "donor", "project"] as const) if (next[k]) sp.set(k, next[k]);
    startTransition(() => router.push(`/status${sp.size ? `?${sp}` : ""}`, { scroll: false }));
  }

  return (
    <div className={`rounded-2xl border border-slate-200/70 bg-white shadow-card transition-opacity ${pending ? "opacity-60" : ""}`} role="search" aria-label="Filter projects">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="status-filter-panel"
        className="flex w-full items-center gap-2 px-4 py-3 text-sm font-medium text-slate-800 lg:hidden">
        <IconSliders size={16} className="text-slate-500" />
        Filters{active > 0 && <span className="rounded-full bg-brand-soft px-1.5 text-xs font-semibold text-brand-strong">{active}</span>}
        <span className="ml-auto text-xs font-normal text-slate-500">{count} project{count === 1 ? "" : "s"}</span>
        <IconChevronDown size={16} className={`text-slate-500 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      <div id="status-filter-panel" className={`${open ? "grid" : "hidden"} grid-cols-2 gap-2 border-t border-slate-100 p-3 lg:grid lg:grid-cols-[repeat(4,minmax(0,1fr))_auto] lg:items-center lg:border-t-0`}>
        <FilterBox label="Vertical">
          <select className={filterSelectClass} value={values.vertical} onChange={(e) => go({ ...values, vertical: e.target.value })}>
            <option value="">All verticals</option>
            {verticals.map((v) => <option key={v.slug} value={v.slug}>{v.name}</option>)}
          </select>
        </FilterBox>
        <FilterBox label="Program">
          <select className={filterSelectClass} value={values.program}
            onChange={(e) => {
              const p = programs.find((x) => x.slug === e.target.value);
              go({ ...values, program: e.target.value, vertical: p ? p.verticalSlug : values.vertical });
            }}>
            <option value="">All programs</option>
            {programs.map((p) => <option key={`${p.verticalSlug}/${p.slug}`} value={p.slug}>{p.name}</option>)}
          </select>
        </FilterBox>
        <FilterBox label="Donor">
          <select className={filterSelectClass} value={values.donor} onChange={(e) => go({ ...values, donor: e.target.value })}>
            <option value="">All donors</option>
            {donors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </FilterBox>
        <FilterBox label="Project">
          <select className={filterSelectClass} value={values.project} onChange={(e) => go({ ...values, project: e.target.value })}>
            <option value="">All projects{projectOptions.length < projects.length ? ` (${projectOptions.length})` : ""}</option>
            {projectOptions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </FilterBox>
        <button type="button" disabled={active === 0} onClick={() => go({ vertical: "", program: "", donor: "", project: "" })}
          className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-brand-strong transition hover:bg-brand-soft disabled:cursor-default disabled:text-slate-400 disabled:hover:bg-transparent lg:col-span-1">
          <IconXCircle size={16} />
          Reset filters
        </button>
      </div>
    </div>
  );
}
