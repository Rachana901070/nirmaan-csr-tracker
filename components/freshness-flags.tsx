// Stale and overdue flags (plan T16, A7, E-case "milestone never updated or stale").
// Words, not colour alone. Completed milestones never get a flag (getFreshness rules, Task 6).
import type { Freshness } from "@/lib/freshness";
import { config } from "@/lib/config";

export function FreshnessFlags({ freshness, className = "" }: { freshness: Freshness; className?: string }) {
  if (!freshness.isOverdue && !freshness.isStale) return null;
  return (
    <span className={`inline-flex flex-wrap gap-1 ${className}`}>
      {freshness.isOverdue && (
        <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">Overdue</span>
      )}
      {freshness.isStale && (
        <span
          className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-900 ring-1 ring-inset ring-orange-300"
          title={`Stale: no progress update for more than ${config.staleDays} days`}
        >
          No update in {freshness.daysSinceUpdate} days
        </span>
      )}
    </span>
  );
}
