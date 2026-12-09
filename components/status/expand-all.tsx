"use client";
// Expand all / Collapse all for the project accordions on Project status (verticals plan, section 9).
// The accordions are native <details>, so this only flips their `open` attribute; everything else stays server-rendered.
export function ExpandAll({ target }: { target: string }) {
  const setAll = (open: boolean) =>
    document.querySelectorAll<HTMLDetailsElement>(`#${target} details[data-project]`).forEach((d) => (d.open = open));
  const btn = "rounded-md px-2 py-1 text-meta font-medium text-brand-strong transition hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-brand";
  return (
    <div className="flex items-center gap-1">
      <button type="button" className={btn} onClick={() => setAll(true)}>Expand all</button>
      <span className="text-slate-300" aria-hidden="true">|</span>
      <button type="button" className={btn} onClick={() => setAll(false)}>Collapse all</button>
    </div>
  );
}
