// One project on My milestones (redesign, layout A): a fold-out card using the browser's own <details>,
// so it needs no JavaScript and works with the keyboard and screen readers.
// Header: programme icon, name, how many need attention, "X of Y done" with a thin bar, and the next due milestone.
// Inside: open milestones ("Coming up") in Ops order, completed ones folded, and the link to add or edit milestones.
import Link from "next/link";
import { needsAttention, type MilestoneStatusRow } from "@/lib/status";
import { formatDue } from "@/lib/freshness";
import { progressPercent } from "@/lib/progress";
import { ProgrammeIcon } from "@/components/ui/programme-icon";
import { MilestoneRow } from "@/components/ops/milestone-row";
import { IconCheckCircle, IconChevronDown, IconPencil } from "@/components/ui/icons";

export function ProjectGroup({
  project,
  rows,
  now,
  defaultOpen = false,
}: {
  project: { id: string; name: string; programme: string };
  /** This project's milestones, already in Ops order (sortForOpsHome). */
  rows: MilestoneStatusRow[];
  now: Date;
  defaultOpen?: boolean;
}) {
  const open = rows.filter((r) => r.latest?.status !== "COMPLETED");
  const done = rows.filter((r) => r.latest?.status === "COMPLETED");
  const attention = open.filter(needsAttention).length;
  const pct = progressPercent(done.length, rows.length);
  const next = open.find((r) => !r.freshness.isOverdue);

  return (
    <details open={defaultOpen} className="group overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 transition-colors hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
        <ProgrammeIcon programme={project.programme} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2">
            <h3 className="min-w-0 max-w-full truncate text-sm font-semibold text-slate-900">{project.name}</h3>
            {attention > 0 && (
              <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-inset ring-red-200">
                {attention} need{attention === 1 ? "s" : ""} attention
              </span>
            )}
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-600">
            {pct === null ? (
              <span>No milestones yet</span>
            ) : (
              <>
                <span
                  className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-slate-200 sm:w-28"
                  role="progressbar"
                  aria-label={`${done.length} of ${rows.length} milestones completed`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={pct}
                >
                  <span className={`block h-full rounded-full ${attention ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${pct}%` }} />
                </span>
                <span className="shrink-0 tabular-nums">
                  {done.length} of {rows.length} done
                </span>
                {next && (
                  <span className="hidden min-w-0 truncate md:inline">
                    · Next: {next.milestone.title}, {formatDue(next.freshness).toLowerCase()}
                  </span>
                )}
              </>
            )}
          </div>
        </div>
        <IconChevronDown size={18} className="shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>

      <div className="border-t border-slate-100">
        {open.length > 0 && (
          <>
            <p className="bg-slate-50/70 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Coming up ({open.length})</p>
            <ul className="divide-y divide-slate-100">
              {open.map((r) => (
                <MilestoneRow key={r.milestone.id} row={r} now={now} />
              ))}
            </ul>
          </>
        )}
        {open.length === 0 && rows.length > 0 && <p className="px-4 py-2.5 text-sm text-slate-600">Every milestone is completed.</p>}
        {done.length > 0 && (
          <details className="group/done border-t border-slate-100">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
              <IconCheckCircle size={14} className="text-sky-700" />
              Completed ({done.length})
              <IconChevronDown size={14} className="transition-transform group-open/done:rotate-180" aria-hidden="true" />
            </summary>
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {done.map((r) => (
                <MilestoneRow key={r.milestone.id} row={r} now={now} />
              ))}
            </ul>
          </details>
        )}
        <Link
          href={`/ops/projects/${project.id}`}
          className="flex items-center gap-1.5 border-t border-slate-100 px-4 py-2.5 text-xs font-medium text-brand-strong transition-colors hover:bg-slate-50"
        >
          <IconPencil size={14} />
          {rows.length === 0 ? "Add milestones" : "Add or edit milestones"}
        </Link>
      </div>
    </details>
  );
}
