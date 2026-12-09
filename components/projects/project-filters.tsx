"use client";
// Search, filters and sort for the Projects page (Task 18c). Every change updates the URL,
// so the view survives refresh and the back button, and the server does the filtering.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { IconChevronDown, IconSearch, IconSliders, IconXCircle } from "@/components/ui/icons";
import { FilterBox, filterSelectClass } from "@/components/ui/filter-box";
import {
  SORTS, SORT_LABELS, STATE_FILTERS, STATE_FILTER_LABELS, hasActiveFilters, projectsHref, type ProjectListParams,
} from "@/lib/projects-list-params";

type Option = { id: string; name: string };
type Vertical = { slug: string; name: string; programs: { slug: string; name: string }[] };

export function ProjectFilters({ params, donors, opsManagers, verticals }: { params: ProjectListParams; donors: Option[]; opsManagers: Option[]; verticals: Vertical[] }) {
  const router = useRouter();
  const [q, setQ] = useState(params.q);
  // E1: on small screens the six filters fold behind a "Filters" button, so the list starts near the top.
  const [showFilters, setShowFilters] = useState(false);
  const activeCount = [params.vertical, params.program, params.donor, params.ops].filter(Boolean).length + (params.state !== "current" ? 1 : 0);
  const first = useRef(true);

  const go = (change: Partial<ProjectListParams>) => router.replace(projectsHref(params, { ...change, page: 1 }), { scroll: false });

  // Search as you type, after a short pause.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => { if (q.trim() !== params.q) go({ q: q.trim() }); }, 350);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = hasActiveFilters(params);
  // Verticals plan: Program lists the chosen vertical's programs; choosing a program also sets its vertical.
  const vertical = verticals.find((v) => v.slug === params.vertical);
  const programs = vertical
    ? vertical.programs.map((p) => ({ ...p, vslug: vertical.slug }))
    : verticals.flatMap((v) => v.programs.map((p) => ({ ...p, vslug: v.slug })));
  const setVertical = (slug: string) => {
    const v = verticals.find((x) => x.slug === slug);
    go({ vertical: slug, program: v && !v.programs.some((p) => p.slug === params.program) ? "" : params.program });
  };
  const clear = () => { setQ(""); router.replace(projectsHref({ ...params, q: "", vertical: "", program: "", state: "current", donor: "", ops: "", page: 1 }), { scroll: false }); };
  return (
    <div className="rounded-2xl border border-slate-200/70 bg-white p-3 shadow-card sm:p-4" role="search">
      <div className="flex flex-col gap-3">
        <label className="relative flex min-h-14 items-center rounded-xl border border-slate-200 bg-slate-50/60 transition focus-within:border-brand focus-within:bg-white focus-within:ring-2 focus-within:ring-brand/20">
          <span className="sr-only">Search</span>
          <span className="pointer-events-none absolute left-3.5 text-slate-400"><IconSearch size={18} /></span>
          <input type="search" className="h-full w-full rounded-xl bg-transparent py-3 pl-10 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus-visible:outline-none"
            value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search projects, programs, places" />
        </label>
        <button type="button" onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters} aria-controls="project-filter-grid"
          className="flex items-center gap-2 rounded-xl px-1 text-sm font-medium text-slate-700 md:hidden">
          <IconSliders size={16} className="text-slate-500" />
          Filters and sort
          {activeCount > 0 && <span className="rounded-full bg-brand-soft px-1.5 text-xs font-semibold text-brand-strong">{activeCount}</span>}
          <IconChevronDown size={16} aria-hidden="true" className={`ml-auto text-slate-500 transition-transform motion-reduce:transition-none ${showFilters ? "rotate-180" : ""}`} />
        </button>
        <div id="project-filter-grid" className={`${showFilters ? "grid" : "hidden"} flex-1 grid-cols-2 gap-2 md:grid md:grid-cols-3 xl:grid-cols-6`}>
          <FilterBox label="Vertical">
            <select className={filterSelectClass} value={params.vertical} onChange={(e) => setVertical(e.target.value)}>
              <option value="">All verticals</option>
              {verticals.map((v) => <option key={v.slug} value={v.slug}>{v.name}</option>)}
            </select>
          </FilterBox>
          <FilterBox label="Program">
            <select className={filterSelectClass} value={params.program}
              onChange={(e) => go({ program: e.target.value, vertical: programs.find((p) => p.slug === e.target.value)?.vslug ?? params.vertical })}>
              <option value="">All programs</option>
              {programs.map((p) => <option key={`${p.vslug}/${p.slug}`} value={p.slug}>{p.name}</option>)}
            </select>
          </FilterBox>
          <FilterBox label="Status">
            <select className={filterSelectClass} value={params.state} onChange={(e) => go({ state: e.target.value as ProjectListParams["state"] })}>
              {STATE_FILTERS.map((s) => <option key={s} value={s}>{STATE_FILTER_LABELS[s]}</option>)}
            </select>
          </FilterBox>
          <FilterBox label="Donor">
            <select className={filterSelectClass} value={params.donor} onChange={(e) => go({ donor: e.target.value })}>
              <option value="">Any donor</option>
              <option value="none">No donor linked yet</option>
              {donors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </FilterBox>
          <FilterBox label="Operations Manager">
            <select className={filterSelectClass} value={params.ops} onChange={(e) => go({ ops: e.target.value })}>
              <option value="">Anyone</option>
              {opsManagers.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </FilterBox>
          <FilterBox label="Sort">
            <select className={filterSelectClass} value={params.sort} onChange={(e) => go({ sort: e.target.value as ProjectListParams["sort"] })}>
              {SORTS.map((s) => <option key={s} value={s}>{SORT_LABELS[s]}</option>)}
            </select>
          </FilterBox>
        </div>
      </div>
      {active && (
        <div className="mt-2 flex justify-end">
          <button type="button" onClick={clear}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-brand-strong transition hover:bg-brand-soft">
            <IconXCircle size={16} />
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}
