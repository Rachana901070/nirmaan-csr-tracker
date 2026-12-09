// Milestone progress line (Task 19a.2). The figure and its rule live in lib/progress.ts.
// Green while all is well; amber when a milestone's latest update is At risk or Delayed (recorded
// statuses, named in the label); a check mark at the end when every milestone is completed.
import { PROGRESS_FORMULA, progressPercent } from "@/lib/progress";

export function ProgressBar({
  completed,
  total,
  atRisk = 0,
  muted = false,
  label = "Milestones",
}: {
  completed: number;
  total: number;
  /** Milestones whose latest update is At risk or Delayed. */
  atRisk?: number;
  /** Grey line, for archived or on-hold projects. */
  muted?: boolean;
  label?: string;
}) {
  const pct = progressPercent(completed, total);
  if (pct === null) {
    return <p className="text-xs text-muted-foreground">No milestones yet</p>;
  }
  const done = pct === 100;
  const fill = muted
    ? "bg-slate-400"
    : atRisk > 0
      ? "bg-gradient-to-r from-amber-400 to-amber-500"
      : "bg-gradient-to-r from-emerald-500 to-green-600";
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2 text-[13px] lg:text-meta">
        <span className="text-slate-700">
          {label}: {completed} of {total} completed
          {atRisk > 0 && !muted && <span className="font-medium text-amber-700"> · {atRisk} at risk or delayed</span>}
        </span>
        <span className="font-semibold tabular-nums text-slate-800" title={PROGRESS_FORMULA}>
          {pct}%
        </span>
      </div>
      <div className="relative flex items-center">
        <div
          className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200/80"
          role="progressbar"
          aria-label={`${label}: ${completed} of ${total} completed${atRisk ? `, ${atRisk} at risk or delayed` : ""}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div className={`h-full rounded-full ${fill} transition-[width] duration-700 ease-out`} style={{ width: `${pct}%` }} />
        </div>
        {done && !muted && (
          <span className="-ml-2 flex size-5 items-center justify-center rounded-full bg-green-600 text-white ring-2 ring-white" aria-hidden="true">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </span>
        )}
      </div>
    </div>
  );
}
