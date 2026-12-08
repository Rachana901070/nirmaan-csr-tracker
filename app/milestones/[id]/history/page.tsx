// Milestone history (plan T19): every progress update and plan change, newest first.
// Ops Managers see their own projects' milestones (404 otherwise, as elsewhere); Partnerships and
// Leadership see any. Read-only: corrections are new entries, so nothing here can be edited (S1).
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageUser } from "@/lib/access";
import { getMilestoneHistory, type HistoryEvent } from "@/lib/history";
import { formatDate, formatDateTime } from "@/lib/freshness";
import { AppHeader } from "@/components/app-header";
import { StatusBadge } from "@/components/status-badge";

export const dynamic = "force-dynamic";

export default async function MilestoneHistoryPage({ params }: PageProps<"/milestones/[id]/history">) {
  const user = await requirePageUser("OPERATIONS_MANAGER", "PARTNERSHIPS", "VIEWER");
  const { id } = await params;
  const history = await getMilestoneHistory(id);
  if (!history) notFound();
  const { milestone, events, updateCount, correctionCount } = history;
  // Same rule as the update form: an Ops Manager only sees their own projects (don't reveal others).
  if (user.role === "OPERATIONS_MANAGER" && milestone.project.operationsManagerId !== user.id) notFound();

  const back =
    user.role === "OPERATIONS_MANAGER"
      ? { href: `/ops/milestones/${milestone.id}`, label: "Back to milestone" }
      : { href: `/status?project=${milestone.project.id}`, label: "Project status" };

  return (
    <>
      <AppHeader user={user} active={user.role === "OPERATIONS_MANAGER" ? undefined : "/status"} />
      <main className="mx-auto w-full max-w-2xl space-y-5 px-4 py-5">
        <Link href={back.href} className="inline-block py-1 text-sm underline underline-offset-4">
          ← {back.label}
        </Link>

        <div>
          <p className="text-xs text-muted-foreground">
            {milestone.project.name} · {milestone.project.location}
          </p>
          <h1 className="text-xl font-semibold leading-snug">History: {milestone.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Planned for {formatDate(milestone.plannedDueDate)} · {updateCount} update{updateCount === 1 ? "" : "s"}
            {correctionCount ? ` · ${correctionCount} correction${correctionCount === 1 ? "" : "s"}` : ""}. Nothing here is ever
            edited or deleted; a mistake is fixed by a new entry.
          </p>
        </div>

        {events.length === 0 ? (
          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">No history yet.</p>
        ) : (
          <ol className="relative space-y-3 border-l-2 border-slate-200 pl-4" aria-label="Timeline, newest first">
            {events.map((e, i) => (
              <Event key={e.id} event={e} isLatest={i === events.findIndex((x) => x.kind === "update")} />
            ))}
          </ol>
        )}
      </main>
    </>
  );
}

function Event({ event: e, isLatest }: { event: HistoryEvent; isLatest: boolean }) {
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
    <li className={`relative rounded-xl border bg-white p-3 text-sm ${e.correctedAt ? "opacity-70" : ""} ${isLatest ? "ring-2 ring-slate-900" : ""}`}>
      <span className="absolute -left-[23px] top-4 size-3 rounded-full border-2 border-white bg-slate-900" aria-hidden />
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
    </li>
  );
}

/** Audit values: dates are stored as "YYYY-MM-DD"; show them like every other date. */
function show(v: string | null) {
  if (!v) return "none";
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? formatDate(new Date(`${v}T00:00:00Z`)) : v;
}
