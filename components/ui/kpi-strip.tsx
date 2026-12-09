// A compact strip of counts (portal refinements, sections 3 and 5): label and number side by side in small bordered cells,
// all in one row on desktop and wrapping into a tight grid on smaller screens. Keeps the status colours of the old tiles.
// Optional href turns a cell into a filter link; `active` marks the filter that is on.
import Link from "next/link";

export const KPI_TONES = {
  teal: "bg-teal-50 text-teal-700 ring-teal-100",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  sky: "bg-sky-50 text-sky-700 ring-sky-100",
  violet: "bg-violet-50 text-violet-700 ring-violet-100",
  amber: "bg-amber-50 text-amber-700 ring-amber-100",
  orange: "bg-orange-50 text-orange-700 ring-orange-100",
  red: "bg-red-50 text-red-700 ring-red-100",
  slate: "bg-slate-100 text-slate-600 ring-slate-200",
} as const;
export type KpiTone = keyof typeof KPI_TONES;

export type KpiItem = { label: string; value: number | string; tone: KpiTone; icon: React.ReactNode; href?: string; active?: boolean };

export function KpiStrip({ title, items, as = "dl" }: { title: string; items: KpiItem[]; as?: "dl" | "nav" }) {
  // Number with a small status-coloured icon on the first line, the label under it (it may wrap to two short lines).
  const cell = (i: KpiItem) => (
    <>
      <span className="flex items-center gap-2">
        <span className={`flex size-6 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ${KPI_TONES[i.tone]}`} aria-hidden="true">{i.icon}</span>
        <span className="text-kpi font-bold tabular-nums text-slate-900">{i.value}</span>
      </span>
      <span className="mt-0.5 block text-meta leading-tight text-slate-600">{i.label}</span>
    </>
  );
  const box = (active?: boolean) =>
    `flex h-full flex-col justify-center rounded-xl border bg-white px-3 py-2 shadow-sm transition ${active ? "border-brand ring-2 ring-brand/30" : "border-slate-200/80"}`;
  const grid = "grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-flow-col xl:auto-cols-fr xl:grid-cols-none";
  if (as === "nav") {
    return (
      <nav aria-label={title} className={grid}>
        {items.map((i) => (
          <Link key={i.label} href={i.href ?? "#"} aria-current={i.active ? "true" : undefined} className={`${box(i.active)} hover:border-brand/50 hover:shadow-card`}>
            {cell(i)}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <section aria-label={title}>
      <dl className={grid}>
        {items.map((i) => (
          <div key={i.label} className={box()}>
            {/* dt before dd (valid HTML); shown number-first with flex-col-reverse. */}
            <div className="flex min-w-0 flex-col-reverse">
              <dt className="mt-0.5 text-meta leading-tight text-slate-600">{i.label}</dt>
              <dd className="flex items-center gap-2">
                <span className={`flex size-6 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ${KPI_TONES[i.tone]}`} aria-hidden="true">{i.icon}</span>
                <span className="text-kpi font-bold tabular-nums text-slate-900">{i.value}</span>
              </dd>
            </div>
          </div>
        ))}
      </dl>
    </section>
  );
}
