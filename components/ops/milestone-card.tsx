// One milestone on the Ops home: what it is, its current status, when it's due, and the last update.
import Link from "next/link";
import type { MilestoneStatusRow } from "@/lib/status";
import { formatDateTime, formatDue, formatRelative } from "@/lib/freshness";
import { StatusBadge } from "@/components/status-badge";
import { FreshnessFlags } from "@/components/freshness-flags";
import { ProgrammeIcon } from "@/components/ui/programme-icon";

export function MilestoneCard({ row, now }: { row: MilestoneStatusRow; now: Date }) {
  const { milestone, project, latest, freshness } = row;
  const completed = latest?.status === "COMPLETED";

  return (
    <Link
      href={`/ops/milestones/${milestone.id}`}
      className={`block min-w-0 rounded-2xl border border-slate-200/70 bg-white shadow-card p-4 ${freshness.isOverdue ? "border-l-4 border-l-red-600" : freshness.isStale ? "border-l-4 border-l-orange-400" : ""} transition duration-150 hover:-translate-y-0.5 hover:shadow-card-hover active:scale-[0.99]`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <ProgrammeIcon programme={project.programme} size="sm" />
          <div className="min-w-0">
            <p className="font-semibold leading-snug break-words text-slate-900">{milestone.title}</p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{project.name}</p>
          </div>
        </div>
        <StatusBadge status={latest?.status ?? null} />
      </div>

      <FreshnessFlags freshness={freshness} className="mt-2" />

      {!completed && (
        <p
          className={`mt-3 text-sm font-medium ${
            freshness.isOverdue ? "text-red-700" : freshness.isDueSoon ? "text-amber-800" : "text-slate-700"
          }`}
        >
          {formatDue(freshness)}
        </p>
      )}

      <p className="mt-1 text-xs text-muted-foreground">
        {latest ? (
          <>
            Updated {formatRelative(latest.recordedAt, now)} by {latest.recordedByName}
            <span className="hidden sm:inline"> · {formatDateTime(latest.recordedAt)}</span>
          </>
        ) : (
          "No update recorded yet. Open it to add the first one."
        )}
      </p>

      {latest && !completed && (
        <p className="mt-2 line-clamp-2 text-sm text-slate-700 break-words">&ldquo;{latest.note}&rdquo;</p>
      )}
    </Link>
  );
}
