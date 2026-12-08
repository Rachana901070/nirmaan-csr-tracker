import Link from "next/link";

 // Status view (plan T9, workflow W4) for Partnerships and Leadership: the latest status of every
// milestone, with when and by whom it was recorded. Filters: donor and project.
import { Suspense } from "react";
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/access";
import { getMilestoneStatuses, summarise, type MilestoneStatusRow } from "@/lib/status";
import { formatDate, formatDateTime, formatDue, formatRelative } from "@/lib/freshness";
import { STATUS_LABELS } from "@/lib/validation/common";
import { AppHeader } from "@/components/app-header";
import { StatusBadge } from "@/components/status-badge";
import { StatusFilters } from "@/components/status/status-filters";
import { FreshnessFlags } from "@/components/freshness-flags";
import { config } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function StatusPage({ searchParams }: PageProps<"/status">) {
  const user = await requirePageUser("PARTNERSHIPS", "VIEWER");
  const sp = await searchParams;
  const projectId = typeof sp.project === "string" ? sp.project : undefined;
  const donorId = typeof sp.donor === "string" ? sp.donor : undefined;
  const now = new Date();

  const [rows, projects, donors] = await Promise.all([
    getMilestoneStatuses({ projectId, donorId }, now),
    db.project.findMany({
      where: { state: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, donors: { select: { donor: { select: { name: true } } } } },
    }),
    db.donor.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  const summary = summarise(rows);
  const donorsByProject = new Map(projects.map((p) => [p.id, p.donors.map((d) => d.donor.name)]));
  const recent = rows
    .filter((r) => r.latest)
    .sort((a, b) => b.latest!.recordedAt.getTime() - a.latest!.recordedAt.getTime())
    .slice(0, 3);

  const groups = new Map<string, MilestoneStatusRow[]>();
  for (const r of rows) groups.set(r.project.id, [...(groups.get(r.project.id) ?? []), r]);

  return (
    <>
      <AppHeader user={user} active="/status" />
      <main className="mx-auto w-full max-w-5xl space-y-5 px-4 py-5">
        <div>
          <h1 className="text-xl font-semibold">Project status</h1>
          <p className="text-sm text-muted-foreground">
            Straight from Operations Managers&apos; updates. Every status shows when and by whom it was recorded.
          </p>
        </div>

        <Suspense>
          <StatusFilters projects={projects.map(({ id, name }) => ({ id, name }))} donors={donors} />
        </Suspense>

        <SummaryBar summary={summary} />

        {recent.length > 0 && (
          <section aria-labelledby="recent" className="rounded-xl border bg-slate-50 p-3">
            <h2 id="recent" className="text-sm font-semibold">
              Latest updates
            </h2>
            <ul className="mt-2 space-y-2">
              {recent.map((r) => (
                <li key={r.latest!.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <StatusBadge status={r.latest!.status} />
                  <span className="font-medium">{r.milestone.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {r.project.name} · {formatRelative(r.latest!.recordedAt, now)} by {r.latest!.recordedByName}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {rows.length === 0 && (
          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
            No milestones match these filters. This donor may not fund that project.
          </p>
        )}

        {[...groups.values()].map((items) => {
          const p = items[0].project;
          return (
            <section key={p.id} className="overflow-hidden rounded-xl border bg-white" aria-label={p.name}>
              <div className="border-b bg-slate-50 px-4 py-3">
                <h2 className="font-semibold">{p.name}</h2>
                <p className="text-xs text-muted-foreground">
                  {p.programme} · {p.location} · Operations Manager: {p.operationsManagerName}
                </p>
                <p className="text-xs text-muted-foreground">Donors: {(donorsByProject.get(p.id) ?? []).join(", ") || "none linked"}</p>
              </div>
              <ul className="divide-y">
                {items.map((r) => (
                  <MilestoneRow key={r.milestone.id} row={r} now={now} />
                ))}
              </ul>
            </section>
          );
        })}
      </main>
    </>
  );
}

function SummaryBar({ summary }: { summary: ReturnType<typeof summarise> }) {
  const items = [
    { label: STATUS_LABELS.DELAYED, value: summary.DELAYED, cls: "text-red-800" },
    { label: STATUS_LABELS.AT_RISK, value: summary.AT_RISK, cls: "text-amber-900" },
    { label: "Overdue", value: summary.overdue, cls: "text-red-800" },
    { label: `No update in ${config.staleDays}+ days`, value: summary.stale, cls: "text-orange-800" },
    { label: STATUS_LABELS.ON_TRACK, value: summary.ON_TRACK, cls: "text-emerald-800" },
    { label: STATUS_LABELS.COMPLETED, value: summary.COMPLETED, cls: "text-sky-800" },
    { label: "No update yet", value: summary.NO_UPDATE, cls: "text-slate-700" },
  ];
  return (
    <dl className="grid grid-cols-4 gap-2 sm:grid-cols-7">
      {items.map((i) => (
        <div key={i.label} className="rounded-lg border bg-white p-2 text-center">
          <dt className="text-[11px] leading-tight text-muted-foreground">{i.label}</dt>
          <dd className={`text-lg font-semibold ${i.cls}`}>{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function MilestoneRow({ row, now }: { row: MilestoneStatusRow; now: Date }) {
  const { milestone, latest, freshness } = row;
  const completed = latest?.status === "COMPLETED";
  return (
    <li className={`space-y-1 px-4 py-3 ${freshness.isOverdue ? "border-l-4 border-l-red-600" : freshness.isStale ? "border-l-4 border-l-orange-400" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 font-medium break-words">{milestone.title}</p>
        <StatusBadge status={latest?.status ?? null} />
      </div>
      <FreshnessFlags freshness={freshness} />
      <p className={`text-xs ${freshness.isOverdue ? "font-medium text-red-700" : "text-slate-600"}`}>
        Planned {formatDate(milestone.plannedDueDate)}
        {!completed && ` · ${formatDue(freshness)}`}
        {latest?.expectedCompletionDate && ` · expected ${formatDate(latest.expectedCompletionDate)}`}
      </p>
      {latest ? (
        <>
          <p className="text-sm text-slate-800 break-words">{latest.note}</p>
          <p className="text-xs text-muted-foreground">
            {formatDateTime(latest.recordedAt)} ({formatRelative(latest.recordedAt, now)}) · {latest.recordedByName}
            {latest.isCorrection ? " · correction" : ""}
          </p>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">No update yet</p>
      )}
      <Link href={`/milestones/${milestone.id}/history`} className="inline-block py-1 text-xs underline underline-offset-4">
        History ›
      </Link>
    </li>
  );
}
