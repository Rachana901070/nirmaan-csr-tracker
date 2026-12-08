"use client";
// Search, filters and sort for the Projects page (Task 18c). Every change updates the URL,
// so the view survives refresh and the back button, and the server does the filtering.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { inputClass } from "@/components/setup/fields";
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
  return (
    <div className="space-y-2 rounded-xl border bg-white p-3" role="search">
      <label className="block text-xs font-medium">
        Search
        <input type="search" className={inputClass} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Project name, programme or location" />
      </label>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <label className="block text-xs font-medium">
          Status
          <select className={inputClass} value={params.state} onChange={(e) => go({ state: e.target.value as ProjectListParams["state"] })}>
            {STATE_FILTERS.map((s) => <option key={s} value={s}>{STATE_FILTER_LABELS[s]}</option>)}
          </select>
        </label>
        <label className="block text-xs font-medium">
          Donor
          <select className={inputClass} value={params.donor} onChange={(e) => go({ donor: e.target.value })}>
            <option value="">Any donor</option>
            <option value="none">No donor linked yet</option>
            {donors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="block text-xs font-medium">
          Operations Manager
          <select className={inputClass} value={params.ops} onChange={(e) => go({ ops: e.target.value })}>
            <option value="">Anyone</option>
            {opsManagers.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
        <label className="block text-xs font-medium">
          Sort
          <select className={inputClass} value={params.sort} onChange={(e) => go({ sort: e.target.value as ProjectListParams["sort"] })}>
            {SORTS.map((s) => <option key={s} value={s}>{SORT_LABELS[s]}</option>)}
          </select>
        </label>
      </div>
      {active && (
        <button type="button" className="py-1 text-sm underline underline-offset-4"
          onClick={() => { setQ(""); router.replace(projectsHref({ ...params, q: "", state: "current", donor: "", ops: "", page: 1 }), { scroll: false }); }}>
          Clear filters
        </button>
      )}
    </div>
  );
}
