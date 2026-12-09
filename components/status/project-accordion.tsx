// One project on Project status (verticals plan, section 9): a native <details> accordion, so it works with the
// keyboard (Tab, Enter, Space) and screen readers without JavaScript.
// Header: vertical icon, name, vertical › program · Ops Manager, a thin bar with done/total, and an attention chip.
// Body: donors and place, then compact milestone rows that keep everything the page showed before
// (status, overdue, stale, at risk, note, when and by whom, expected date, photos, planned activities, history).
import Link from "next/link";
import { needsAttention, WARNING_STATUSES, type MilestoneStatusRow } from "@/lib/status";
import { formatDate, formatDateTime, formatDue, formatRelative } from "@/lib/freshness";
import { progressPercent } from "@/lib/progress";
import { StatusBadge } from "@/components/status-badge";
import { FreshnessFlags } from "@/components/freshness-flags";
import { EvidenceGallery } from "@/components/evidence/evidence-gallery";
import { PlannedActivities } from "@/components/milestones/planned-activities";
import { VerticalIcon } from "@/components/ui/vertical-icon";
import { HierarchyLabel } from "@/components/hierarchy/hierarchy-label";
import { IconAlertTriangle, IconCheckCircle, IconChevronDown, IconChevronRight } from "@/components/ui/icons";

export function ProjectAccordion({ rows, donors, now, defaultOpen = false }: { rows: MilestoneStatusRow[]; donors: string[]; now: Date; defaultOpen?: boolean }) {
  const p = rows[0].project;
  const done = rows.filter((r) => r.latest?.status === "COMPLETED").length;
  const attention = rows.filter(needsAttention).length;
  const pct = progressPercent(done, rows.length) ?? 0;
  const warn = rows.some((r) => r.freshness.isOverdue || (r.latest && WARNING_STATUSES.includes(r.latest.status)));

  return (
    <details data-project open={defaultOpen} className="group border-b border-slate-100 last:border-b-0">
      <summary className="grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-4 py-3 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand md:grid-cols-[auto_minmax(0,1fr)_14rem_10.5rem_auto] lg:grid-cols-[auto_minmax(0,1fr)_15rem_12rem_auto] [&::-webkit-details-marker]:hidden">
        <VerticalIcon vertical={p.program.vertical.slug} size="sm" />
        <div className="min-w-0">
          <h3 className="text-item font-semibold text-slate-900 break-words lg:text-section">{p.name}</h3>
          <p className="mt-0.5 text-meta text-slate-500 lg:text-[15px]">
            <HierarchyLabel program={p.program} />
            <span aria-hidden="true"> · </span>
            <span className="sr-only">, Operations Manager </span>
            {p.operationsManagerName}
          </p>
        </div>
        <div className="col-span-2 flex items-center gap-2 md:col-span-1">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label={`${done} of ${rows.length} milestones completed`}
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <span className={`block h-full rounded-full ${warn ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${pct}%` }} />
          </span>
          <span className="shrink-0 text-meta tabular-nums text-slate-600 lg:text-[15px]">{done}/{rows.length} · {pct}%</span>
          <span className="shrink-0 md:hidden"><Attention n={attention} /></span>
        </div>
        <div className="hidden justify-self-end md:block">
          <Attention n={attention} />
        </div>
        <IconChevronDown size={20} aria-hidden="true"
          className="hidden shrink-0 text-slate-400 transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none md:block" />
      </summary>

      <div className="border-t border-slate-100 bg-slate-50/40 motion-safe:animate-[fade-in_150ms_ease-out]">
        <p className="px-4 pt-2.5 text-meta text-slate-500 lg:text-[15px]">
          Donors: {donors.join(", ") || "none linked"} · {p.location}
        </p>
        <ul className="divide-y divide-slate-100">
          {rows.map((r) => <Row key={r.milestone.id} row={r} now={now} />)}
        </ul>
      </div>
    </details>
  );
}

function Attention({ n }: { n: number }) {
  return n > 0 ? (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-amber-50 px-2 py-0.5 text-badge font-semibold lg:text-meta text-amber-900 ring-1 ring-inset ring-amber-200">
      <IconAlertTriangle size={12} />
      {n} need{n === 1 ? "s" : ""} attention
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-badge font-medium text-emerald-700 lg:text-meta">
      <IconCheckCircle size={12} />
      On track
    </span>
  );
}

function Row({ row, now }: { row: MilestoneStatusRow; now: Date }) {
  const { milestone, latest, freshness } = row;
  const completed = latest?.status === "COMPLETED";
  const bar = freshness.isOverdue ? "before:bg-red-600" : freshness.isStale ? "before:bg-orange-400"
    : latest && WARNING_STATUSES.includes(latest.status) ? "before:bg-amber-400" : "before:bg-transparent";
  return (
    <li className={`relative grid gap-x-6 gap-y-1 px-4 py-3 before:absolute before:inset-y-0 before:left-0 before:w-[3px] sm:grid-cols-[minmax(0,1fr)_auto] ${bar}`}>
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-item font-medium text-slate-900 break-words">{milestone.title}</p>
          <StatusBadge status={latest?.status ?? null} />
          <FreshnessFlags freshness={freshness} />
        </div>
        {latest ? (
          <>
            <p className="text-body text-slate-700 break-words lg:text-[17px]">{latest.note}</p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-slate-500 lg:text-[15px]">
              <span title={formatDateTime(latest.recordedAt)}>
                {formatRelative(latest.recordedAt, now)} · {latest.recordedByName}{latest.isCorrection ? " · correction" : ""}
              </span>
              <Link href={`/milestones/${milestone.id}/history`} className="inline-flex items-center gap-0.5 font-medium text-brand-strong hover:underline">
                History <IconChevronRight size={12} />
              </Link>
            </p>
            {/* Status view is for Partnerships and Leadership, who may both see photos (19e-1). */}
            {latest.evidence.length > 0 && <EvidenceGallery items={latest.evidence} />}
          </>
        ) : (
          <p className="flex flex-wrap items-center gap-x-3 text-meta text-slate-500 lg:text-[15px]">
            No update yet
            <Link href={`/milestones/${milestone.id}/history`} className="inline-flex items-center gap-0.5 font-medium text-brand-strong hover:underline">
              History <IconChevronRight size={12} />
            </Link>
          </p>
        )}
        {/* Decision ms-6: Partnerships and Leadership see the plan too, folded and read-only. */}
        <PlannedActivities items={milestone.plannedActivities} variant="folded" />
      </div>
      <div className={`text-meta sm:text-right lg:text-[15px] ${freshness.isOverdue ? "text-red-700" : "text-slate-600"}`}>
        <p className={freshness.isOverdue ? "font-semibold" : ""}>Due {formatDate(milestone.plannedDueDate)}</p>
        {!completed && <p>{formatDue(freshness)}</p>}
        {latest?.expectedCompletionDate && <p className="text-slate-600">Expected {formatDate(latest.expectedCompletionDate)}</p>}
      </div>
    </li>
  );
}
