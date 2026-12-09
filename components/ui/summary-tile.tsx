// Summary tiles (Task 19a.2). SummaryTile: a count with an icon on a pastel chip. White card on
// tablets and desktops, a soft pastel card on phones (as in the reference designs). Counts shown here
// are recorded figures, straight from saved entries. With href the tile filters the page below it;
// `active` marks the filter that is on now. SummaryHero: the "Summary, at a glance" lead tile.
import Link from "next/link";
import { SummaryWave } from "@/components/ui/decor";

export const TILE_TONES = {
  teal: { chip: "bg-teal-50 text-teal-700 ring-teal-100", phone: "bg-teal-50/80" },
  green: { chip: "bg-emerald-50 text-emerald-700 ring-emerald-100", phone: "bg-emerald-50/80" },
  sky: { chip: "bg-sky-50 text-sky-700 ring-sky-100", phone: "bg-sky-50/80" },
  violet: { chip: "bg-violet-50 text-violet-700 ring-violet-100", phone: "bg-violet-50/80" },
  amber: { chip: "bg-amber-50 text-amber-700 ring-amber-100", phone: "bg-amber-50/80" },
  orange: { chip: "bg-orange-50 text-orange-700 ring-orange-100", phone: "bg-orange-50/80" },
  red: { chip: "bg-red-50 text-red-700 ring-red-100", phone: "bg-red-50/80" },
  slate: { chip: "bg-slate-100 text-slate-600 ring-slate-200", phone: "bg-slate-100/80" },
} as const;
export type TileTone = keyof typeof TILE_TONES;

export function SummaryTile({
  icon,
  label,
  value,
  tone = "slate",
  href,
  active,
  hint,
  stackOnMobile,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  tone?: TileTone;
  href?: string;
  active?: boolean;
  hint?: string;
  /** Kept for compatibility: tiles are always stacked (icon above the number) from tablet width up. */
  stackOnMobile?: boolean;
}) {
  const t = TILE_TONES[tone];
  const body = (
    <>
      <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${t.chip}`}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-2xl font-bold leading-tight tabular-nums text-slate-900">{value}</span>
        <span className="block text-[13px] lg:text-meta leading-snug break-words text-slate-600">{label}</span>
        {hint && <span className="block text-badge text-slate-500">{hint}</span>}
      </span>
    </>
  );
  const cls = `flex h-full ${stackOnMobile ? "flex-col items-start" : "items-center"} gap-3 rounded-2xl border p-4 transition duration-150 sm:flex-col sm:items-start sm:bg-white sm:shadow-card ${t.phone} ${
    active ? "border-brand ring-2 ring-brand/30" : "border-slate-200/70"
  }`;
  return href ? (
    <Link href={href} aria-current={active ? "true" : undefined} className={`${cls} hover:-translate-y-0.5 hover:shadow-card-hover`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function SummaryHero({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="relative flex h-full min-h-24 items-center gap-4 overflow-hidden rounded-2xl border border-teal-100 bg-gradient-to-br from-teal-50 via-emerald-50 to-teal-100/80 p-5 shadow-card">
      <SummaryWave />
      <span className="relative flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white/70 text-brand-strong shadow-sm">{icon}</span>
      <span className="relative min-w-0">
        <span className="block text-lg font-bold text-slate-900">{title}</span>
        <span className="block text-sm text-slate-600">{subtitle}</span>
      </span>
    </div>
  );
}

/** The reference layout: a "Summary" lead tile, then the count tiles. The lead tile shows from tablet width up. */
export function SummaryRow({
  hero,
  label,
  cols = 4,
  children,
}: {
  hero: { icon: React.ReactNode; title: string; subtitle: string };
  label: string;
  cols?: 3 | 4;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-3 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,3fr)]">
      <div className="hidden sm:block">
        <SummaryHero {...hero} />
      </div>
      <nav aria-label={label} className={`grid gap-3 ${cols === 4 ? "grid-cols-2 md:grid-cols-4" : "grid-cols-1 sm:grid-cols-3"}`}>
        {children}
      </nav>
    </div>
  );
}
