// Read-only planned activities (decisions ms-6, ms-7): what Partnerships expect to be done for a milestone.
// Two shapes: "section" (Ops milestone page: first 5 shown, the rest behind "Show all"), and "folded"
// (Project status: one line "Planned activities (N)" that opens). No ticks: it's an informational list.
import { IconChevronDown, IconListChecks } from "@/components/ui/icons";

const SHOWN = 5;

function Items({ items, start = 1 }: { items: string[]; start?: number }) {
  return (
    <ol start={start} className="list-decimal space-y-1 pl-5 text-body text-slate-800 marker:text-meta marker:text-slate-400">
      {items.map((a, i) => (
        <li key={i} className="break-words pl-0.5">
          {a}
        </li>
      ))}
    </ol>
  );
}

export function PlannedActivities({ items, variant }: { items: string[]; variant: "section" | "folded" }) {
  if (items.length === 0) return null;

  if (variant === "folded") {
    return (
      <details className="group/pa">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded text-meta font-medium text-slate-600 hover:text-slate-900 [&::-webkit-details-marker]:hidden">
          <IconListChecks size={14} className="text-slate-400" />
          Planned activities ({items.length})
          <IconChevronDown size={14} className="transition-transform group-open/pa:rotate-180" aria-hidden="true" />
        </summary>
        <div className="mt-1.5">
          <Items items={items} />
        </div>
      </details>
    );
  }

  return (
    <section aria-labelledby="planned-activities" className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-card">
      <h2 id="planned-activities" className="flex flex-wrap items-baseline gap-x-2 text-section font-semibold text-slate-900">
        <span className="flex items-center gap-2">
          <IconListChecks size={16} className="text-brand" />
          Planned activities ({items.length})
        </span>
        <span className="text-xs font-normal text-muted-foreground">set by Partnerships</span>
      </h2>
      <div className="mt-2">
        <Items items={items.slice(0, SHOWN)} />
        {items.length > SHOWN && (
          <details className="group/more">
            <summary className="mt-1.5 inline-flex cursor-pointer list-none items-center gap-1 text-xs font-medium text-brand-strong hover:underline [&::-webkit-details-marker]:hidden">
              <span className="group-open/more:hidden">Show all {items.length}</span>
              <span className="hidden group-open/more:inline">Show fewer</span>
              <IconChevronDown size={14} className="transition-transform group-open/more:rotate-180" aria-hidden="true" />
            </summary>
            <div className="mt-1">
              <Items items={items.slice(SHOWN)} start={SHOWN + 1} />
            </div>
          </details>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">This is the plan. Record what was actually done in your update below.</p>
    </section>
  );
}
