"use client";

// "New donor update" (T10; project scope from the Partnerships refinements, R1): donor, then projects, then the reporting
// period, then Generate draft. Projects are loaded for the chosen donor only (its linked active projects) and default to
// "All linked projects", which is what every report covered before. The server checks the choice again.
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { donorUpdateCreateSchema, fieldErrorsOf, type FieldErrors } from "@/lib/validation";
import { IconSearch } from "@/components/ui/icons";

type DonorOption = { id: string; name: string; projectCount: number; suggestedStart: string };
type ProjectOption = { id: string; name: string; vertical: string; program: string; location: string; milestones: number };
type Loaded = { state: "idle" } | { state: "loading" } | { state: "error"; message: string } | { state: "ready"; projects: ProjectOption[] };

const SEARCH_FROM = 7; // show the project search box once a donor has this many linked projects

export function NewDonorUpdateForm({ donors, today }: { donors: DonorOption[]; today: string }) {
  const router = useRouter();
  const [donorId, setDonorId] = useState("");
  const [loaded, setLoaded] = useState<Loaded>({ state: "idle" });
  const [allLinked, setAllLinked] = useState(true);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState(today);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const request = useRef(0);

  async function pickDonor(id: string) {
    setDonorId(id);
    setErrors({});
    setFormError(null);
    setAllLinked(true); // a new donor starts again from "All linked projects"
    setChosen(new Set());
    setQuery("");
    const d = donors.find((x) => x.id === id);
    if (d) setPeriodStart(d.suggestedStart); // day after the last sent update, or 3 months back
    if (!id) return setLoaded({ state: "idle" });
    const mine = ++request.current;
    setLoaded({ state: "loading" });
    try {
      const res = await fetch(`/api/donors/${id}/projects`);
      const data = await res.json().catch(() => ({}));
      if (mine !== request.current) return; // the person picked another donor meanwhile
      if (!res.ok) return setLoaded({ state: "error", message: data.error ?? "Couldn't load this donor's projects." });
      setLoaded({ state: "ready", projects: data.projects as ProjectOption[] });
    } catch {
      if (mine === request.current) setLoaded({ state: "error", message: "No connection. Pick the donor again to retry." });
    }
  }

  const projects = useMemo(() => (loaded.state === "ready" ? loaded.projects : []), [loaded]);
  const reportable = projects.filter((p) => p.milestones > 0);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? projects.filter((p) => `${p.name} ${p.vertical} ${p.program} ${p.location}`.toLowerCase().includes(q)) : projects;
  }, [projects, query]);
  const noProjects = loaded.state === "ready" && reportable.length === 0;

  function toggle(id: string) {
    setErrors({});
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const payload = { donorId, periodStart, periodEnd, allLinked, projectIds: allLinked ? [] : [...chosen] };
    const check = donorUpdateCreateSchema.safeParse(payload);
    if (!check.success) return setErrors(fieldErrorsOf(check.error).fieldErrors);
    setErrors({});
    setFormError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/donor-updates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrors(data.fieldErrors ?? {});
        setFormError(data.fieldErrors ? null : (data.error ?? "Could not create the draft."));
        return setBusy(false);
      }
      router.push(`/partnerships/donor-updates/${data.donorUpdate.id}`);
    } catch {
      setFormError("No connection. Try again.");
      setBusy(false);
    }
  }

  const input = "mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm shadow-sm outline-none transition-colors focus:border-brand";
  const err = (k: string) => (errors[k]?.[0] ? <p className="mt-1 text-sm text-red-700">{errors[k]![0]}</p> : null);
  const step = "flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[11px] font-semibold text-brand-strong";

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {/* Order on a phone: donor, projects, period. On a wide screen the project list sits on the right. */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:grid-rows-[auto_1fr]">
        <div className="lg:col-start-1 lg:row-start-1">
          <label className="block text-xs font-medium text-slate-600">
            <span className="flex items-center gap-2"><span className={step}>1</span>Donor</span>
            <select className={input} value={donorId} onChange={(e) => void pickDonor(e.target.value)}>
              <option value="">Choose a donor…</option>
              {donors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.projectCount} project{d.projectCount === 1 ? "" : "s"})
                </option>
              ))}
            </select>
            {err("donorId")}
          </label>

        </div>

        <fieldset className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <legend className="flex items-center gap-2 text-xs font-medium text-slate-600"><span className={step}>2</span>Projects</legend>
          <div className="mt-1 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-sm">
            {loaded.state === "idle" && <p className="text-slate-500">Choose a donor to see its linked projects.</p>}
            {loaded.state === "loading" && <p className="text-slate-500" aria-live="polite">Loading this donor&apos;s projects…</p>}
            {loaded.state === "error" && <p role="alert" className="text-red-700">{loaded.message}</p>}
            {noProjects && (
              <p className="text-amber-900">
                This donor has no active linked projects with milestones yet. Link a project to it on the{" "}
                <Link href="/partnerships/projects" className="font-medium underline underline-offset-4">Projects</Link> page first.
              </p>
            )}
            {loaded.state === "ready" && !noProjects && (
              <div className="space-y-2">
                <label className="flex items-center gap-2">
                  <input type="radio" name="scope" className="size-4 accent-[var(--color-brand,#0f766e)]" checked={allLinked} onChange={() => { setAllLinked(true); setErrors({}); }} />
                  <span><span className="font-medium">All linked projects</span> <span className="text-slate-500">({reportable.length})</span></span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="scope" className="size-4 accent-[var(--color-brand,#0f766e)]" checked={!allLinked} onChange={() => { setAllLinked(false); setErrors({}); }} />
                  <span className="font-medium">Choose projects</span>
                  {!allLinked && <span className="text-slate-500">({chosen.size} chosen)</span>}
                </label>

                {!allLinked && (
                  <div className="space-y-2 pl-6">
                    {projects.length >= SEARCH_FROM && (
                      <label className="relative block">
                        <span className="sr-only">Search this donor&apos;s projects</span>
                        <IconSearch size={14} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400" />
                        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search projects, programs, places"
                          className="h-9 w-full rounded-lg border border-slate-300 bg-white pr-2 pl-8 text-sm outline-none focus:border-brand" />
                      </label>
                    )}
                    <ul className="max-h-56 space-y-1 overflow-y-auto pr-1" aria-label="Linked projects">
                      {visible.map((p) => (
                        <li key={p.id}>
                          <label className={`flex items-start gap-2 rounded-lg px-2 py-1.5 ${p.milestones === 0 ? "opacity-60" : "hover:bg-white"}`}>
                            <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-brand,#0f766e)]" disabled={p.milestones === 0}
                              checked={chosen.has(p.id)} onChange={() => toggle(p.id)} />
                            <span className="min-w-0">
                              <span className="block break-words font-medium text-slate-900">{p.name}</span>
                              <span className="block truncate text-xs text-slate-500">
                                {p.vertical} › {p.program} · {p.location}{p.milestones === 0 ? " · no milestones yet" : ""}
                              </span>
                            </span>
                          </label>
                        </li>
                      ))}
                      {visible.length === 0 && <li className="px-2 py-1.5 text-slate-500">No project matches.</li>}
                    </ul>
                  </div>
                )}
                {err("projectIds")}
              </div>
            )}
          </div>
        </fieldset>

        <div className="lg:col-start-1 lg:row-start-2">
            <fieldset>
              <legend className="flex items-center gap-2 text-xs font-medium text-slate-600"><span className={step}>3</span>Reporting period</legend>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <label className="block text-xs text-slate-600">
                  From
                  <input type="date" className={input} value={periodStart} onChange={(e) => { setPeriodStart(e.target.value); setErrors({}); }} />
                  {err("periodStart")}
                </label>
                <label className="block text-xs text-slate-600">
                  To
                  <input type="date" className={input} value={periodEnd} onChange={(e) => { setPeriodEnd(e.target.value); setErrors({}); }} />
                  {err("periodEnd")}
                </label>
              </div>
            </fieldset>
        </div>
      </div>

      {formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}
      {donors.length === 0 && (
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          No donors yet. Add one with <strong>Add donor</strong> on the{" "}
          <Link href="/partnerships/projects" className="font-medium text-brand-strong underline underline-offset-4">Projects</Link> page first.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy || donors.length === 0 || noProjects || loaded.state === "loading"}>
          <span className={step + " bg-white/20 text-current"}>4</span>
          {busy ? "Generating draft…" : "Generate draft"}
        </Button>
        <p className="text-xs text-muted-foreground">Built only from recorded entries. You review and approve it next.</p>
      </div>
    </form>
  );
}
