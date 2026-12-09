// Leadership dashboard pieces (Task 19d). Every number is "Calculated" and carries its formula.
// Status colours always come with an icon and a word, never colour alone; each chart has a table view.
import { InfoTip } from "@/components/ui/info-tip";
import { VerticalIcon } from "@/components/ui/vertical-icon";
import { HierarchyLabel } from "@/components/hierarchy/hierarchy-label";
import { ProgressBar } from "@/components/ui/progress-bar";
import { IconAlertCircle, IconAlertTriangle, IconCheckCircle, IconHelp, IconMapPin } from "@/components/ui/icons";
import Link from "next/link";
import { HEALTH_LABELS, type GroupRow, type Health, type ProjectHealth } from "@/lib/dashboard";

// ---------- KPI tile with a 30-day trend ----------

export function KpiTile({
  id,
  icon,
  label,
  value,
  delta,
  deltaUnit = "",
  goodWhen,
  formula,
  previousLabel,
}: {
  id: string;
  icon: React.ReactNode;
  label: string;
  value: string;
  /** Change since 30 days ago, or null when there is nothing to compare with. */
  delta: number | null;
  deltaUnit?: string;
  goodWhen: "up" | "down";
  formula: string;
  /** e.g. "30%" — the value 30 days ago, said in words next to the change. */
  previousLabel: string;
}) {
  const dir = delta === null || delta === 0 ? "flat" : delta > 0 ? "up" : "down";
  const good = dir !== "flat" && dir === goodWhen;
  const tone = dir === "flat" ? "text-slate-600" : good ? "text-emerald-700" : "text-red-700";
  const words =
    delta === null ? "No earlier figure to compare" : dir === "flat" ? `No change from ${previousLabel}` : `${delta > 0 ? "+" : "−"}${Math.abs(delta)}${deltaUnit} from ${previousLabel}`;
  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-200/70 bg-white p-4 shadow-card sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft sm:size-10 text-brand-strong ring-1 ring-inset ring-teal-100" aria-hidden="true">
          {icon}
        </span>
        <span className="flex items-center gap-0.5">
          <span className="rounded-md bg-violet-50 px-1.5 py-0.5 text-badge font-medium text-violet-800">Calculated</span>
          <InfoTip id={id} label={`How "${label}" is calculated`}>
            <span className="block">{formula}.</span>
            <span className="mt-2 block text-slate-600">The change compares today with the same calculation 30 days ago.</span>
          </InfoTip>
        </span>
      </div>
      <p className="mt-3 text-xs leading-snug text-slate-600 sm:text-[13px] lg:text-meta">{label}</p>
      <p className="text-2xl font-bold tabular-nums text-slate-900 sm:text-3xl">{value}</p>
      <p className={`mt-auto flex items-start gap-1 pt-1 text-xs font-medium sm:text-[13px] lg:text-meta ${tone}`}>
        {dir !== "flat" && <span className="mt-0.5 shrink-0"><TrendArrow up={dir === "up"} /></span>}
        <span>{words}</span>
        {dir !== "flat" && <span className="sr-only">{good ? "(better)" : "(worse)"}</span>}
      </p>
    </div>
  );
}

function TrendArrow({ up }: { up: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={up ? "" : "rotate-180"}>
      <path d="M12 19V5" />
      <path d="m5 12 7-7 7 7" />
    </svg>
  );
}

// ---------- Health: colours, icons, the segmented bar and its key ----------

export const HEALTH_STYLE: Record<Health, { fill: string; pill: string; icon: React.ReactNode }> = {
  OFF_TRACK: { fill: "bg-red-500", pill: "bg-red-50 text-red-800 ring-red-200", icon: <IconAlertCircle size={14} /> },
  ATTENTION: { fill: "bg-amber-500", pill: "bg-amber-50 text-amber-900 ring-amber-200", icon: <IconAlertTriangle size={14} /> },
  ON_TRACK: { fill: "bg-emerald-500", pill: "bg-emerald-50 text-emerald-800 ring-emerald-200", icon: <IconCheckCircle size={14} /> },
  NO_MILESTONES: { fill: "bg-slate-300", pill: "bg-slate-100 text-slate-700 ring-slate-200", icon: <IconHelp size={14} /> },
};
const HEALTH_ORDER: Health[] = ["ON_TRACK", "ATTENTION", "OFF_TRACK", "NO_MILESTONES"];
const HEALTH_RULE: Record<Health, string> = {
  OFF_TRACK: "any milestone delayed or overdue",
  ATTENTION: "any milestone at risk, or no update in 14+ days",
  ON_TRACK: "none of the above",
  NO_MILESTONES: "no milestones added yet",
};

export function HealthPill({ health }: { health: Health }) {
  const s = HEALTH_STYLE[health];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${s.pill}`}>
      {s.icon}
      {HEALTH_LABELS[health]}
    </span>
  );
}

export function HealthBar({ counts }: { counts: Record<Health, number> }) {
  const total = HEALTH_ORDER.reduce((n, h) => n + counts[h], 0);
  const shown = HEALTH_ORDER.filter((h) => counts[h] > 0);
  return (
    <div className="space-y-4">
      {total > 0 && (
        <div className="flex h-4 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={shown.map((h) => `${HEALTH_LABELS[h]}: ${counts[h]}`).join(", ")}>
          {shown.map((h) => (
            <div key={h} className={`${HEALTH_STYLE[h].fill} first:rounded-l-full last:rounded-r-full`} style={{ width: `${(counts[h] / total) * 100}%` }} title={`${HEALTH_LABELS[h]}: ${counts[h]}`} />
          ))}
        </div>
      )}
      <ul className="grid gap-2 sm:grid-cols-2">
        {HEALTH_ORDER.filter((h) => h !== "NO_MILESTONES" || counts[h] > 0).map((h) => (
          <li key={h} className="flex items-start gap-2.5 text-sm">
            <span className={`mt-1 size-3 shrink-0 rounded-full ${HEALTH_STYLE[h].fill}`} aria-hidden="true" />
            <span className="min-w-0">
              <span className="font-semibold tabular-nums text-slate-900">{counts[h]}</span>{" "}
              <span className="text-slate-800">{HEALTH_LABELS[h]}</span>
              <span className="block text-xs text-slate-500">{HEALTH_RULE[h]}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- Weekly activity (single series column chart, with a table view) ----------

const weekFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export function WeeklyActivity({ weeks }: { weeks: { start: Date; end: Date; count: number }[] }) {
  const max = Math.max(1, ...weeks.map((w) => w.count));
  const top = niceMax(max);
  return (
    <div className="space-y-3">
      <div className="relative h-44 pl-7" aria-hidden="true">
        {/* Hairline grid at 0, half and top. */}
        {[0, 0.5, 1].map((f) => (
          <div key={f} className="absolute inset-x-0 left-7 border-t border-slate-100" style={{ bottom: `${f * 100}%` }}>
            <span className="absolute -left-7 -translate-y-1/2 text-badge tabular-nums text-slate-500">{Math.round(top * f)}</span>
          </div>
        ))}
        <div className="absolute inset-0 left-7 flex items-end justify-around gap-1">
          {weeks.map((w, i) => (
            <div key={i} className="group relative flex h-full w-full max-w-12 flex-col items-center justify-end">
              <span className="mb-1 text-xs font-medium tabular-nums text-slate-700">{w.count > 0 ? w.count : ""}</span>
              <div
                className={`w-full max-w-6 rounded-t ${i === weeks.length - 1 ? "bg-brand" : "bg-brand/35"} transition-opacity group-hover:opacity-80`}
                style={{ height: `${(w.count / top) * 100}%`, minHeight: w.count > 0 ? 4 : 0 }}
              />
              <span className="pointer-events-none absolute bottom-full z-10 mb-6 hidden whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow-lg group-hover:block">
                {weekFmt.format(w.start)} – {weekFmt.format(w.end)}: {w.count} update{w.count === 1 ? "" : "s"}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-around gap-1 pl-7 text-badge text-slate-500" aria-hidden="true">
        {weeks.map((w, i) => (
          <span key={i} className="w-full max-w-12 text-center">{i === weeks.length - 1 ? "This week" : weekFmt.format(w.end)}</span>
        ))}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-brand-strong hover:underline">Show as a table</summary>
        <table className="mt-2 w-full text-left text-sm">
          <thead>
            <tr className="text-xs text-slate-500">
              <th className="py-1 font-medium">Week</th>
              <th className="py-1 text-right font-medium">Updates recorded</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="py-1">{weekFmt.format(w.start)} – {weekFmt.format(w.end)}</td>
                <td className="py-1 text-right tabular-nums">{w.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

function niceMax(n: number): number {
  for (const step of [2, 4, 6, 8, 10, 20, 40, 50, 100, 200, 500, 1000]) if (n <= step) return step;
  return Math.ceil(n / 1000) * 1000;
}

// ---------- One row per project ----------

export function ProjectHealthList({ projects }: { projects: ProjectHealth[] }) {
  const rank: Record<Health, number> = { OFF_TRACK: 0, ATTENTION: 1, NO_MILESTONES: 2, ON_TRACK: 3 };
  const rows = [...projects].sort((a, b) => rank[a.health] - rank[b.health] || a.name.localeCompare(b.name));
  return (
    <ul className="divide-y divide-slate-100">
      {rows.map((p) => (
        <li key={p.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1fr)_17rem] md:items-center md:gap-6">
          <div className="flex min-w-0 items-start gap-3">
            <VerticalIcon vertical={p.program.vertical.slug} size="md" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold text-slate-900">{p.name}</span>
                <HealthPill health={p.health} />
              </div>
              <HierarchyLabel program={p.program} className="block text-xs text-slate-500" />
              <p className="flex items-center gap-1 text-xs text-slate-500">
                <IconMapPin size={13} className="shrink-0 text-brand" />
                {p.location} · {p.operationsManagerName.replace(/\s*\(demo\)$/, "")}
              </p>
              {p.reasons.length > 0 && (
                <p className="text-[13px] lg:text-meta text-slate-700">
                  <span className="sr-only">Why: </span>
                  {p.reasons.join(" · ")}
                </p>
              )}
            </div>
          </div>
          <ProgressBar completed={p.completed} total={p.total} atRisk={p.atRisk} />
        </li>
      ))}
    </ul>
  );
}

/**
 * "By vertical" table (decision D6). Rows link to the dashboard filtered to that vertical (or program).
 * A real table, so screen readers read it as one; numbers are right-aligned and tabular.
 */
export function GroupTable({ rows, by, hrefFor }: { rows: GroupRow[]; by: "vertical" | "program"; hrefFor: (slug: string) => string }) {
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full min-w-[34rem] text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-badge font-medium uppercase tracking-wide text-slate-500">
            <th scope="col" className="px-5 py-2 font-medium">{by === "vertical" ? "Vertical" : "Program"}</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Projects</th>
            <th scope="col" className="px-3 py-2 font-medium">Milestones completed</th>
            <th scope="col" className="px-5 py-2 text-right font-medium">Need attention</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((g) => (
            <tr key={g.key} className="transition-colors hover:bg-slate-50">
              <th scope="row" className="px-5 py-2.5 text-left font-medium text-slate-900">
                <Link href={hrefFor(g.slug)} className="hover:text-brand-strong hover:underline">{g.name}</Link>
              </th>
              <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{g.projects}</td>
              <td className="px-3 py-2.5">
                <span className="flex items-center gap-2">
                  <span className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                    <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${g.progress ?? 0}%` }} />
                  </span>
                  <span className="tabular-nums text-slate-700">{g.completed} / {g.total}{g.progress !== null ? ` (${g.progress}%)` : ""}</span>
                </span>
              </td>
              <td className={`px-5 py-2.5 text-right tabular-nums ${g.needAttention ? "font-semibold text-amber-800" : "text-slate-400"}`}>
                {g.needAttention || "–"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
