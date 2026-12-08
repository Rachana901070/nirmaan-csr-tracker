"use client";
// Search, filters and sort for the Projects page (Task 18c). Every change updates the URL,
// so the view survives refresh and the back button, and the server does the filtering.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { IconSearch, IconXCircle } from "@/components/ui/icons";
import { FilterBox, filterSelectClass } from "@/components/ui/filter-box";
import {
  SORTS, SORT_LABELS, STATE_FILTERS, STATE_FILTER_LABELS, hasActiveFilters, projectsHref, type ProjectListParams,
} from "@/lib/projects-list-params";

type Option = { id: string; name: string };

export function ProjectFilters({ params, donors, opsManagers }: { params: ProjectListParams; donors: Option[]; opsManagers: Option[] }) {
  const router = useRouter();
  const [q, setQ] = useState(params.q);
  const first = useRef(true);

  const go = (change: Partial<ProjectListParams>) => router.replace(projectsHref(params, { ...change, page: 1 }), { scroll: false });

  // Search as you type, after a short pause.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => { if (q.trim() !== params.q) go({ q: q.trim() }); }, 350);
    return () => clearTimeout(t);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = hasActiveFilters(params);
  const clear = () => { setQ(""); router.replace(projectsHref({ ...params, q: "", state: "current", donor: "", ops: "", page: 1 }), { scroll: false }); };
  return (
    <div className="rounded-2xl border border-slate-200/70 bg-white p-3 shadow-card sm:p-4" role="search">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-stretch">
        <label className="relative flex min-h-14 items-center rounded-xl border border-slate-200 bg-slate-50/60 transition focus-within:border-brand focus-within:bg-white focus-within:ring-2 focus-within:ring-brand/20 xl:w-80 xl:shrink-0">
          <span className="sr-only">Search</span>
          <span className="pointer-events-none absolute left-3.5 text-slate-400"><IconSearch size={18} /></span>
          <input type="search" className="h-full w-full rounded-xl bg-transparent py-3 pl-10 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus-visible:outline-none"
            value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search projects, programmes, places" />
        </label>
        <div className="grid flex-1 grid-cols-2 gap-2 md:grid-cols-4">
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
