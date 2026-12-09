"use client";
// Dashboard filters (verticals plan, D6): Vertical → Program, in the URL as slugs (?vertical=&program=).
// Changing the vertical clears a program that isn't part of it. The server recalculates every figure.
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { FilterBox, filterSelectClass } from "@/components/ui/filter-box";
import { IconXCircle } from "@/components/ui/icons";

type Vertical = { slug: string; name: string; programs: { slug: string; name: string }[] };

export function DashboardFilters({ verticals, vertical, program }: { verticals: Vertical[]; vertical: string; program: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const v = verticals.find((x) => x.slug === vertical);
  const programs = v ? v.programs.map((p) => ({ ...p, vslug: v.slug })) : verticals.flatMap((x) => x.programs.map((p) => ({ ...p, vslug: x.slug })));
  const go = (nextV: string, nextP: string) => {
    const nv = verticals.find((x) => x.slug === nextV);
    if (nextP && nv && !nv.programs.some((p) => p.slug === nextP)) nextP = "";
    const sp = new URLSearchParams();
    if (nextV) sp.set("vertical", nextV);
    if (nextP) sp.set("program", nextP);
    startTransition(() => router.push(`/dashboard${sp.size ? `?${sp}` : ""}`, { scroll: false }));
  };
  return (
    <div role="search" aria-label="Filter the dashboard"
      className={`grid grid-cols-2 gap-2 rounded-2xl border border-slate-200/70 bg-white p-3 shadow-card transition-opacity sm:grid-cols-[minmax(0,16rem)_minmax(0,16rem)_auto] sm:items-center ${pending ? "opacity-60" : ""}`}>
      <FilterBox label="Vertical">
        <select className={filterSelectClass} value={vertical} onChange={(e) => go(e.target.value, program)}>
          <option value="">All verticals</option>
          {verticals.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
        </select>
      </FilterBox>
      <FilterBox label="Program">
        <select className={filterSelectClass} value={program}
          onChange={(e) => go(programs.find((p) => p.slug === e.target.value)?.vslug ?? vertical, e.target.value)}>
          <option value="">All programs</option>
          {programs.map((p) => <option key={`${p.vslug}/${p.slug}`} value={p.slug}>{p.name}</option>)}
        </select>
      </FilterBox>
      <button type="button" disabled={!vertical && !program} onClick={() => go("", "")}
        className="col-span-2 inline-flex items-center justify-center gap-1.5 justify-self-start rounded-lg px-3 py-2 text-sm font-medium text-brand-strong transition hover:bg-brand-soft disabled:cursor-default disabled:text-slate-400 disabled:hover:bg-transparent sm:col-span-1">
        <IconXCircle size={16} />
        Reset filters
      </button>
    </div>
  );
}
