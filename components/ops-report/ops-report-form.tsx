"use client";

// Generate a project report (portal refinements, section 9): projects (one, several or all assigned), the reporting period,
// then Generate report. No donor. The list holds only this manager's projects; the server checks the choice again.
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { fieldErrorsOf, type FieldErrors } from "@/lib/validation";
import { opsReportCreateSchema } from "@/lib/validation/ops-report";
import { IconSearch } from "@/components/ui/icons";

export type OpsProjectOption = { id: string; name: string; vertical: string; program: string; location: string; state: string; milestones: number };

const SEARCH_FROM = 7;
const STATE: Record<string, string> = { ON_HOLD: "On hold", COMPLETED: "Completed" };

function shift(key: string, months: number, day?: "first" | "last"): string {
  const [y, m] = key.split("-").map(Number);
  const d = day === "last" ? new Date(Date.UTC(y, m - 1 + months + 1, 0)) : new Date(Date.UTC(y, m - 1 + months, 1));
  return d.toISOString().slice(0, 10);
}

export function OpsReportForm({ projects, today, preselect }: { projects: OpsProjectOption[]; today: string; preselect?: string }) {
  const router = useRouter();
  const pre = projects.some((p) => p.id === preselect && p.milestones > 0) ? preselect! : null;
  const [allAssigned, setAllAssigned] = useState(!pre);
  const [chosen, setChosen] = useState<Set<string>>(new Set(pre ? [pre] : []));
  const [query, setQuery] = useState("");
  const [periodStart, setPeriodStart] = useState(shift(today, 0, "first"));
  const [periodEnd, setPeriodEnd] = useState(today);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reportable = projects.filter((p) => p.milestones > 0);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? projects.filter((p) => `${p.name} ${p.vertical} ${p.program} ${p.location}`.toLowerCase().includes(q)) : projects;
  }, [projects, query]);

  const presets = [
    { label: "This month", start: shift(today, 0, "first"), end: today },
    { label: "Last month", start: shift(today, -1, "first"), end: shift(today, -1, "last") },
    { label: "Last 3 months", start: shift(today, -2, "first"), end: today },
  ];

  function toggle(id: string) {
    setChosen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { allAssigned, projectIds: allAssigned ? [] : [...chosen], periodStart, periodEnd };
    const parsed = opsReportCreateSchema.safeParse(body);
    if (!parsed.success) {
      setErrors(fieldErrorsOf(parsed.error).fieldErrors);
      return;
    }
    setBusy(true);
    setErrors({});
    setFormError(null);
    try {
      const res = await fetch("/api/ops-reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed.data) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setErrors(data.fieldErrors ?? {});
        setFormError(data.fieldErrors ? null : (data.error ?? "Couldn't generate the report. Please try again."));
        setBusy(false);
        return;
      }
      router.push(`/ops/reports/${data.id}`);
    } catch {
      setFormError("No connection. Check your signal and try again.");
      setBusy(false);
    }
  }

  if (reportable.length === 0) {
    return <p className="text-body text-slate-600">None of your projects has milestones yet, so there is nothing to report.</p>;
  }

  const radio = "size-4 accent-[var(--color-brand,#0f766e)]";
  const input = "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-body shadow-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15";

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <fieldset className="space-y-2">
        <legend className="text-label font-medium text-slate-800">Projects</legend>
        <label className="flex items-center gap-2 text-body">
          <input type="radio" name="scope" className={radio} checked={allAssigned} onChange={() => setAllAssigned(true)} />
          All my projects <span className="text-meta text-slate-500">({reportable.length})</span>
        </label>
        <label className="flex items-center gap-2 text-body">
          <input type="radio" name="scope" className={radio} checked={!allAssigned} onChange={() => setAllAssigned(false)} />
          Choose projects
        </label>
        {!allAssigned && (
          <div className="space-y-2 rounded-xl border border-slate-200 p-3">
            {projects.length >= SEARCH_FROM && (
              <label className="relative block">
                <span className="sr-only">Search projects</span>
                <IconSearch size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search projects" className={`${input} pl-9`} />
              </label>
            )}
            <ul className="max-h-72 space-y-1 overflow-y-auto" aria-label="Your projects">
              {visible.map((p) => {
                const empty = p.milestones === 0;
                return (
                  <li key={p.id}>
                    <label className={`flex items-start gap-2.5 rounded-lg px-2 py-1.5 ${empty ? "opacity-60" : "hover:bg-slate-50"}`}>
                      <input type="checkbox" className={`${radio} mt-0.5`} checked={chosen.has(p.id)} disabled={empty} onChange={() => toggle(p.id)} />
                      <span className="min-w-0">
                        <span className="block text-body font-medium break-words text-slate-900">{p.name}</span>
                        <span className="block text-meta text-slate-500">
                          {p.vertical} › {p.program} · {p.location}{STATE[p.state] ? ` · ${STATE[p.state]}` : ""}{empty ? " · no milestones yet" : ""}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
              {visible.length === 0 && <li className="px-2 py-1.5 text-body text-slate-500">No project matches.</li>}
            </ul>
            <p className="text-meta text-slate-500" aria-live="polite">{chosen.size} selected</p>
          </div>
        )}
        {errors.projectIds && <p className="text-meta text-red-700" role="alert">{errors.projectIds[0]}</p>}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-label font-medium text-slate-800">Reporting period</legend>
        <div className="flex flex-wrap gap-1.5">
          {presets.map((pr) => {
            const on = pr.start === periodStart && pr.end === periodEnd;
            return (
              <button key={pr.label} type="button" aria-pressed={on} onClick={() => { setPeriodStart(pr.start); setPeriodEnd(pr.end); }}
                className={`rounded-full px-3 py-1 text-meta font-medium ring-1 ring-inset transition ${on ? "bg-brand-soft text-brand-strong ring-brand/40" : "text-slate-600 ring-slate-200 hover:bg-slate-50"}`}>
                {pr.label}
              </button>
            );
          })}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 sm:max-w-md">
          <label className="space-y-1">
            <span className="text-label text-slate-700">Start date</span>
            <input type="date" value={periodStart} max={periodEnd || undefined} onChange={(e) => setPeriodStart(e.target.value)} className={input} required />
            {errors.periodStart && <span className="block text-meta text-red-700">{errors.periodStart[0]}</span>}
          </label>
          <label className="space-y-1">
            <span className="text-label text-slate-700">End date</span>
            <input type="date" value={periodEnd} min={periodStart || undefined} onChange={(e) => setPeriodEnd(e.target.value)} className={input} required />
            {errors.periodEnd && <span className="block text-meta text-red-700">{errors.periodEnd[0]}</span>}
          </label>
        </div>
      </fieldset>

      {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-body text-red-800 ring-1 ring-inset ring-red-200">{formError}</p>}
      <Button type="submit" disabled={busy}>{busy ? "Generating…" : "Generate report"}</Button>
    </form>
  );
}
