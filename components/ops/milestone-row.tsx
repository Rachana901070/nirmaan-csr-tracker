// One milestone as a compact row (My milestones redesign, layout A). Replaces the tall MilestoneCard.
// Name, status badge, due date or flag in words, and a chevron; the whole row opens the progress-update page.
// A thin bar on the left edge marks why it needs attention; the same reason is always written out, never colour alone.
import Link from "next/link";
import { WARNING_STATUSES, type MilestoneStatusRow } from "@/lib/status";
import { formatDue, formatRelative } from "@/lib/freshness";
import { StatusBadge } from "@/components/status-badge";
import { IconChevronRight } from "@/components/ui/icons";

type Mark = { bar: string; label: string };

/** Why this milestone needs attention, most serious first (same order as sortForOpsHome). */
function attentionMark(r: MilestoneStatusRow): Mark | null {
  const f = r.freshness;
  if (r.latest?.status === "COMPLETED") return null;
  if (f.isOverdue) return { bar: "bg-red-600", label: "Overdue" };
  if (f.isStale) return { bar: "bg-orange-400", label: "No recent update" };
  if (f.isDueSoon) return { bar: "bg-amber-400", label: "Due soon" };
  if (r.latest && WARNING_STATUSES.includes(r.latest.status)) return { bar: "bg-amber-400", label: "Marked at risk or delayed" };
  return null;
}

export function MilestoneRow({ row, now, showProject = false }: { row: MilestoneStatusRow; now: Date; showProject?: boolean }) {
  const { milestone, project, latest, freshness: f } = row;
  const completed = latest?.status === "COMPLETED";
  const mark = attentionMark(row);

  const due = completed ? (
    <span className="text-slate-600">Done {latest ? formatRelative(latest.recordedAt, now) : ""}</span>
  ) : (
    <span className={f.isOverdue ? "font-semibold text-red-700" : f.isDueSoon ? "font-medium text-amber-800" : "text-slate-600"}>{formatDue(f)}</span>
  );

  return (
    <li>
      <Link
        href={`/ops/milestones/${milestone.id}`}
        className="relative flex items-center gap-3 py-2.5 pl-4 pr-3 transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 sm:py-2"
      >
        {mark && <span aria-hidden="true" className={`absolute inset-y-1.5 left-0 w-1 rounded-r ${mark.bar}`} />}
        {mark && <span className="sr-only">{mark.label}: </span>}
        <div className="min-w-0 flex-1">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
            <p className="min-w-0 truncate text-item font-medium text-slate-900 sm:flex-1" title={milestone.title}>
              {milestone.title}
            </p>
            <div className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-meta tabular-nums sm:justify-end">
              <StatusBadge status={latest?.status ?? null} />
              {due}
              {f.isStale && <span className="font-medium text-orange-800">No update in {f.daysSinceUpdate} days</span>}
            </div>
          </div>
          {showProject && <p className="mt-0.5 truncate text-meta text-muted-foreground">{project.name}</p>}
        </div>
        <IconChevronRight size={16} className="shrink-0 text-slate-400" />
      </Link>
    </li>
  );
}
