// Milestone history (plan T19): every progress update and plan change, newest first.
// Ops Managers see their own projects' milestones (404 otherwise, as elsewhere); Partnerships and
// Leadership see any. Read-only: corrections are new entries, so nothing here can be edited (S1).
import { notFound } from "next/navigation";
import { requirePageUser } from "@/lib/access";
import { getMilestoneHistory, type HistoryEvent } from "@/lib/history";
import { formatDate, formatDateTime } from "@/lib/freshness";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { programLabel } from "@/lib/hierarchy/types";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/status-badge";
import { EvidenceGallery } from "@/components/evidence/evidence-gallery";
import { canViewEvidence } from "@/lib/evidence/evidence";

export const metadata = { title: "Milestone history" };

export const dynamic = "force-dynamic";

export default async function MilestoneHistoryPage({ params }: PageProps<"/milestones/[id]/history">) {
  const user = await requirePageUser("OPERATIONS_MANAGER", "PARTNERSHIPS", "VIEWER");
  const { id } = await params;
  const history = await getMilestoneHistory(id);
  if (!history) notFound();
  const { milestone, events, updateCount, correctionCount } = history;
  // Same rule as the update form: an Ops Manager only sees their own projects (don't reveal others).
  if (user.role === "OPERATIONS_MANAGER" && milestone.project.operationsManagerId !== user.id) notFound();

  // Task 19e: who may see and remove the photos on these updates.
  const photos = {
    view: canViewEvidence(user, milestone.project.operationsManagerId),
    remove: user.role === "PARTNERSHIPS" || (user.role === "OPERATIONS_MANAGER" && user.id === milestone.project.operationsManagerId),
  };
  const back =
    user.role === "OPERATIONS_MANAGER"
      ? { href: `/ops/milestones/${milestone.id}`, label: "Back to milestone" }
      : { href: `/status?project=${milestone.project.id}`, label: "Project status" };

  return (
    <AppShell user={user} width="narrow">
      <div className="space-y-5">
        <PageHeader
          back={back}
          eyebrow={`${programLabel(milestone.project.program)} › ${milestone.project.name} · ${milestone.project.location}`}
          title={`History: ${milestone.title}`}
          description={
            <>
              Planned for {formatDate(milestone.plannedDueDate)} · {updateCount} update{updateCount === 1 ? "" : "s"}
              {correctionCount ? ` · ${correctionCount} correction${correctionCount === 1 ? "" : "s"}` : ""}. Nothing here is ever
              edited or deleted; a mistake is fixed by a new entry.
            </>
          }
        />

        {events.length === 0 ? (
          <EmptyState title="No history yet">Updates and plan changes will appear here, newest first.</EmptyState>
        ) : (
          <ol className="relative space-y-3 border-l-2 border-slate-200 pl-4" aria-label="Timeline, newest first">
            {events.map((e, i) => (
              <Event key={e.id} event={e} isLatest={i === events.findIndex((x) => x.kind === "update")} photos={photos} />
            ))}
          </ol>
        )}
      </div>
    </AppShell>
  );
}

function Event({ event: e, isLatest, photos }: { event: HistoryEvent; isLatest: boolean; photos: { view: boolean; remove: boolean } }) {
  if (e.kind === "plan") {
    return (
      <li className="relative rounded-xl border border-dashed bg-slate-50 p-3 text-sm">
        <span className="absolute -left-[23px] top-4 size-3 rounded-full border-2 border-white bg-slate-400" aria-hidden />
        <p className="font-medium">{e.action === "create" ? "Milestone added" : "Plan changed"}</p>
        <ul className="mt-1 space-y-0.5 text-xs text-slate-700">
          {e.changes.map((c) => (
            <li key={c.field}>
              {c.field}: {c.from ? <span className="line-through">{show(c.from)}</span> : null}
              {c.from ? " → " : ""}
              <span className="font-medium">{show(c.to)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-muted-foreground">
          {formatDateTime(e.at)} · {e.by}
        </p>
      </li>
    );
  }

  return (
    <li className={`relative rounded-2xl border border-slate-200/70 bg-white shadow-card p-3 text-sm ${e.correctedAt ? "opacity-70" : ""} ${isLatest ? "ring-2 ring-brand" : ""}`}>
      <span className="absolute -left-[23px] top-4 size-3 rounded-full border-2 border-white bg-brand" aria-hidden />
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={e.status} />
        {isLatest && <span className="text-[11px] font-semibold uppercase tracking-wide">Current</span>}
        {e.corrects && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-900">Correction</span>}
        {e.correctedAt && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">Corrected later</span>}
        {e.aiAssisted && <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-900">AI-assisted, confirmed</span>}
      </div>
      <p className={`mt-2 break-words ${e.correctedAt ? "line-through decoration-slate-400" : ""}`}>{e.note}</p>
      {e.activitiesDone && <p className="mt-1 text-xs text-slate-700">Activities: {e.activitiesDone}</p>}
      {e.expectedCompletionDate && <p className="mt-1 text-xs text-slate-700">Expected by {formatDate(e.expectedCompletionDate)}</p>}
      {e.corrects && (
        <p className="mt-1 text-xs text-amber-900">
          Corrects the entry of {formatDateTime(e.corrects.at)}
          {e.corrects.reason ? `: ${e.corrects.reason}` : ""}
        </p>
      )}
      {e.correctedAt && <p className="mt-1 text-xs text-muted-foreground">Corrected on {formatDateTime(e.correctedAt)}; kept for the record.</p>}
      <p className="mt-1 text-xs text-muted-foreground">
        {formatDateTime(e.at)} · {e.by}
      </p>
      {photos.view && e.evidence.length > 0 && (
        <div className="mt-3">
          <EvidenceGallery items={e.evidence} canDelete={photos.remove} />
        </div>
      )}
    </li>
  );
}

/** Audit values: dates are stored as "YYYY-MM-DD"; show them like every other date. */
function show(v: string | null) {
  if (!v) return "none";
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? formatDate(new Date(`${v}T00:00:00Z`)) : v;
}
