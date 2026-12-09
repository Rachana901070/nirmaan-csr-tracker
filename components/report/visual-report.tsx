// The visual donor report (Partnerships refinements, section 4). One component for the draft preview and the A4 export,
// so the exported PDF matches what Partnerships approved. Renders only the stored snapshot (ReportContent): every figure,
// bar and table comes from recorded entries; nothing is calculated from live data here and nothing is invented.
// Charts are plain CSS and inline SVG (R6): they print reliably and need no chart library.
// Internal review information (sources, audit trail, controls) is never part of this component.
// BAR, CHIP, StatusBar and Ring are also used by the Operations Manager report (components/ops-report).
import { formatDate } from "@/lib/freshness";
import { statusLabel } from "@/lib/donor-update/report";
import { STATUS_ORDER, type Metrics, type ProjectSection, type ReportContent, type StatusKey } from "@/lib/donor-update/report-types";
import { STATUS_LABELS } from "@/lib/validation/common";

export const BAR: Record<StatusKey, string> = {
  COMPLETED: "bg-sky-600",
  ON_TRACK: "bg-emerald-500",
  AT_RISK: "bg-amber-500",
  DELAYED: "bg-red-500",
  NOT_STARTED: "bg-slate-400",
  NO_UPDATE: "bg-slate-200",
};
export const CHIP: Record<StatusKey, string> = {
  COMPLETED: "bg-sky-50 text-sky-800 ring-sky-200",
  ON_TRACK: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  AT_RISK: "bg-amber-50 text-amber-900 ring-amber-200",
  DELAYED: "bg-red-50 text-red-800 ring-red-200",
  NOT_STARTED: "bg-slate-100 text-slate-700 ring-slate-200",
  NO_UPDATE: "bg-white text-slate-600 ring-slate-200",
};

const d = (key: string | null) => (key ? formatDate(new Date(`${key}T00:00:00Z`)) : "");
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export type ReportMode = "screen" | "print";

export function VisualReport({ content, title, mode = "screen" }: { content: ReportContent; title: string; mode?: ReportMode }) {
  const single = content.projects.length === 1;
  return (
    <article className="visual-report space-y-6 text-slate-800" data-mode={mode}>
      <ReportHeader content={content} title={title} />
      <Overview content={content} single={single} />
      {content.projects.map((p, i) => (
        <ProjectBlock key={p.id} p={p} index={i} total={content.projects.length} asOf={content.asOf} mode={mode} />
      ))}
      <p className="report-footnote border-t border-slate-200 pt-3 text-badge leading-relaxed text-slate-500">
        Prepared by Nirmaan from progress recorded by its project teams. Statuses are as of {d(content.asOf)}. &quot;During the
        period&quot; lists only updates recorded between {d(content.periodStart)} and {d(content.periodEnd)}. Percentages are
        completed milestones divided by all milestones.
      </p>
    </article>
  );
}

function ReportHeader({ content, title }: { content: ReportContent; title: string }) {
  return (
    <header className="report-header border-b-2 border-brand pb-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {/* Text wordmark until Nirmaan provides a logo file (N1). */}
          <p className="font-serif text-xl font-semibold tracking-tight text-brand-strong">Nirmaan</p>
          <p className="text-badge font-medium uppercase tracking-[0.14em] text-slate-500">CSR progress report</p>
        </div>
        <dl className="text-right text-xs text-slate-600">
          <div><dt className="inline">Prepared for </dt><dd className="inline font-semibold text-slate-900">{content.donorName}</dd></div>
          <div><dt className="inline">Generated </dt><dd className="inline">{d(content.generatedOn)}</dd></div>
        </dl>
      </div>
      <h1 className="mt-4 text-xl font-semibold leading-snug text-slate-900 sm:text-2xl">{title}</h1>
      <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
        <dt className="text-slate-500">Reporting period</dt>
        <dd>{d(content.periodStart)} to {d(content.periodEnd)}</dd>
        <dt className="text-slate-500">{content.projects.length === 1 ? "Project" : "Projects"}</dt>
        <dd className="min-w-0 break-words">{content.projects.map((p) => p.name).join(" · ")}</dd>
      </dl>
    </header>
  );
}

function Overview({ content, single }: { content: ReportContent; single: boolean }) {
  const o = content.overview;
  const kpis = single
    ? [
        { label: "Milestones", value: String(o.milestones) },
        { label: "Completed", value: String(o.completed) },
        { label: "Complete", value: o.percent === null ? "–" : `${o.percent}%` },
        { label: "Need attention", value: String(o.needAttention), warn: o.needAttention > 0 },
        { label: "Updates in period", value: String(o.updatesInPeriod) },
      ]
    : [
        { label: "Projects", value: String(o.projects) },
        { label: "Milestones", value: String(o.milestones) },
        { label: "Completed", value: String(o.completed) },
        { label: "Complete", value: o.percent === null ? "–" : `${o.percent}%` },
        { label: "Need attention", value: String(o.needAttention), warn: o.needAttention > 0 },
      ];
  return (
    <section aria-labelledby="report-overview" className="report-block space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="report-overview" className="text-base font-semibold text-slate-900">{single ? "Project at a glance" : "Portfolio at a glance"}</h2>
        <p className="text-xs text-slate-500">Status as of {d(content.asOf)}</p>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2">
            <dt className="text-badge text-slate-500">{k.label}</dt>
            <dd className={`text-lg font-semibold tabular-nums ${k.warn ? "text-amber-700" : "text-slate-900"}`}>{k.value}</dd>
          </div>
        ))}
      </dl>
      {o.milestones > 0 && <StatusBar metrics={o} label="Milestone status across the report" />}
      {!single && o.updatesInPeriod >= 0 && (
        <p className="text-xs text-slate-600">During the period: {plural(o.updatesInPeriod, "progress update")} recorded across {plural(o.projects, "project")}.</p>
      )}
      <p className="text-sm leading-relaxed">{content.intro}</p>
      {!single && content.projects.length > 1 && <ProjectComparison projects={content.projects} />}
    </section>
  );
}

/** One horizontal bar per project: completed share, with the count. Only for reports with several projects. */
function ProjectComparison({ projects }: { projects: ProjectSection[] }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-slate-600">Milestones completed by project</p>
      <ul className="space-y-1.5">
        {projects.map((p) => (
          <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-3 text-xs sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_5.5rem]">
            <span className="truncate text-slate-700 sm:col-auto">{p.name}</span>
            <span className="col-span-2 row-start-2 h-2 overflow-hidden rounded-full bg-slate-200 sm:col-span-1 sm:row-start-auto" role="img"
              aria-label={`${p.name}: ${p.metrics.completed} of ${p.metrics.milestones} milestones completed`}>
              <span className="block h-full rounded-full bg-sky-600" style={{ width: `${p.metrics.percent ?? 0}%` }} />
            </span>
            <span className="text-right tabular-nums text-slate-600">{p.metrics.completed}/{p.metrics.milestones} · {p.metrics.percent ?? 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StatusBar({ metrics, label }: { metrics: Metrics; label: string }) {
  const parts = STATUS_ORDER.filter((s) => metrics.statusCounts[s] > 0);
  const total = metrics.milestones || 1;
  return (
    <div className="space-y-1.5">
      <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100" role="img"
        aria-label={`${label}: ${parts.map((s) => `${statusLabel(s)} ${metrics.statusCounts[s]}`).join(", ")}`}>
        {parts.map((s) => (
          <span key={s} className={`${BAR[s]} h-full`} style={{ width: `${(metrics.statusCounts[s] / total) * 100}%` }} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-badge text-slate-600" aria-hidden="true">
        {parts.map((s) => (
          <li key={s} className="inline-flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${BAR[s]}`} />
            {statusLabel(s)} <span className="tabular-nums font-medium text-slate-800">{metrics.statusCounts[s]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Ring({ percent }: { percent: number | null }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const p = percent ?? 0;
  return (
    <svg viewBox="0 0 56 56" className="size-16 shrink-0" role="img" aria-label={percent === null ? "No milestones" : `${p}% of milestones completed`}>
      <circle cx="28" cy="28" r={r} fill="none" stroke="#e2e8f0" strokeWidth="6" />
      <circle cx="28" cy="28" r={r} fill="none" stroke="#0284c7" strokeWidth="6" strokeLinecap="round"
        strokeDasharray={`${(p / 100) * c} ${c}`} transform="rotate(-90 28 28)" />
      <text x="28" y="31.5" textAnchor="middle" className="fill-slate-900 text-badge font-semibold">{percent === null ? "–" : `${p}%`}</text>
    </svg>
  );
}

function ProjectBlock({ p, index, total, asOf, mode }: { p: ProjectSection; index: number; total: number; asOf: string; mode: ReportMode }) {
  const m = p.metrics;
  return (
    <section aria-labelledby={`proj-${p.id}`} className={`report-project space-y-4 rounded-xl border border-slate-200 p-4 ${index > 0 ? "report-project-break" : ""}`}>
      <header className="flex flex-wrap items-start gap-4">
        <Ring percent={m.percent} />
        <div className="min-w-[14rem] flex-1">
          {total > 1 && <p className="text-badge font-medium uppercase tracking-wide text-slate-500">Project {index + 1} of {total}</p>}
          <h2 id={`proj-${p.id}`} className="text-lg font-semibold leading-snug break-words text-slate-900">{p.name}</h2>
          <p className="text-xs text-slate-600">{p.vertical} › {p.program} · {p.location}</p>
          <p className="text-xs text-slate-500">Project timeline {d(p.startDate)} to {d(p.endDate)}</p>
        </div>
        <dl className="grid grid-cols-3 gap-2 text-center text-xs sm:w-auto">
          <div className="rounded-lg bg-slate-50 px-2.5 py-1.5"><dt className="text-slate-500">Completed</dt><dd className="font-semibold tabular-nums text-slate-900">{m.completed}/{m.milestones}</dd></div>
          <div className="rounded-lg bg-slate-50 px-2.5 py-1.5"><dt className="text-slate-500">Remaining</dt><dd className="font-semibold tabular-nums text-slate-900">{m.milestones - m.completed}</dd></div>
          <div className="rounded-lg bg-slate-50 px-2.5 py-1.5"><dt className="text-slate-500">Attention</dt><dd className={`font-semibold tabular-nums ${m.needAttention ? "text-amber-700" : "text-slate-900"}`}>{m.needAttention}</dd></div>
        </dl>
      </header>

      {m.milestones > 0 && <StatusBar metrics={m} label={`Milestone status for ${p.name}`} />}
      <p className="text-sm leading-relaxed">{p.narrative}</p>

      <div className="report-block space-y-2">
        <h3 className="text-sm font-semibold text-slate-900">Milestone progress <span className="font-normal text-slate-500">· as of {d(asOf)}</span></h3>
        <div className="overflow-x-auto">
          <table className="w-full table-fixed border-collapse text-left text-xs">
            <colgroup><col className="w-[30%]" /><col className="w-[16%]" /><col className="w-[20%]" /><col /></colgroup>
            <thead>
              <tr className="border-b border-slate-200 text-badge uppercase tracking-wide text-slate-500">
                <th className="py-1.5 pr-2 font-medium">Milestone</th>
                <th className="py-1.5 pr-2 font-medium">Status</th>
                <th className="py-1.5 pr-2 font-medium">Date</th>
                <th className="py-1.5 font-medium">Latest update</th>
              </tr>
            </thead>
            <tbody>
              {p.milestones.map((ms) => (
                <tr key={ms.id} className="border-b border-slate-100 align-top">
                  <td className="py-1.5 pr-2 font-medium break-words text-slate-900">{ms.title}</td>
                  <td className="py-1.5 pr-2">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-badge font-medium ring-1 ring-inset ${CHIP[ms.status]}`}>{statusLabel(ms.status)}</span>
                    {ms.overdue && <span className="mt-0.5 block text-badge font-medium text-red-700">Overdue</span>}
                  </td>
                  <td className="py-1.5 pr-2 text-slate-700">
                    {ms.completedOn ? <>Completed {d(ms.completedOn)}</> : ms.expectedCompletionDate ? <>Expected {d(ms.expectedCompletionDate)}<span className="block text-badge text-slate-500">Planned {d(ms.plannedDueDate)}</span></> : <>Due {d(ms.plannedDueDate)}</>}
                  </td>
                  <td className="py-1.5 break-words text-slate-700">{ms.note ?? <span className="text-slate-400">No update recorded yet</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 report-two-col">
        <div className="report-block space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Activities and achievements <span className="font-normal text-slate-500">· during the period</span></h3>
          {p.period.length === 0 ? (
            <p className="text-xs text-slate-500">No progress update was recorded in this period.</p>
          ) : (
            <ol className="space-y-2 border-l-2 border-slate-200 pl-3">
              {p.period.map((e) => (
                <li key={e.id} className="text-xs">
                  <p className="text-badge text-slate-500">{d(e.recordedOn)} · {e.milestoneTitle} · {STATUS_LABELS[e.status]}{e.isCorrection ? " (correction)" : ""}</p>
                  <p className="break-words text-slate-800">{e.note}</p>
                  {e.activitiesDone && <p className="mt-0.5 break-words text-slate-600"><span className="font-medium">Activities:</span> {e.activitiesDone}</p>}
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="space-y-4">
          <div className="report-block space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">Challenges and risks</h3>
            {p.risks.length === 0 ? (
              <p className="text-xs text-slate-500">None recorded. Every milestone is on track, not yet started or completed.</p>
            ) : (
              <ul className="space-y-2">
                {p.risks.map((r) => (
                  <li key={r.milestoneTitle} className="rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2 text-xs">
                    <p className="font-medium text-slate-900">{r.milestoneTitle} <span className="font-normal text-amber-900">· {statusLabel(r.status)}{r.overdue ? ", overdue" : ""}</span></p>
                    <p className="text-slate-600">Planned {d(r.plannedDueDate)}{r.expectedCompletionDate ? ` · now expected ${d(r.expectedCompletionDate)}` : ""}</p>
                    {r.reason && <p className="mt-0.5 break-words text-slate-700">{r.reason}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="report-block space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">Next steps</h3>
            {p.nextSteps.length === 0 ? (
              <p className="text-xs text-slate-500">All milestones are completed.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {p.nextSteps.map((n) => (
                  <li key={n.milestoneTitle}>
                    <p><span className="font-medium text-slate-900">{n.milestoneTitle}</span> <span className="text-slate-500">· {n.dateKind === "expected" ? "expected" : "due"} {d(n.date)}</span></p>
                    {n.plannedActivities.length > 0 && (
                      <p className="break-words text-slate-600">Planned activities: {n.plannedActivities.join("; ")}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {p.photos.length > 0 && (
        <div className="report-block space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Photo evidence</h3>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {p.photos.map((ph) => (
              <li key={ph.id} className="report-photo space-y-1">
                {/* eslint-disable-next-line @next/next/no-img-element -- private photos come from an authenticated route */}
                <img src={`/api/evidence/${ph.id}${mode === "print" ? "" : "?size=thumb"}`} alt={ph.caption} loading="lazy"
                  width={ph.width ?? undefined} height={ph.height ?? undefined}
                  style={{ aspectRatio: ph.width && ph.height ? `${ph.width} / ${ph.height}` : "4 / 3" }}
                  className="h-auto max-h-56 w-full rounded-lg border border-slate-200 bg-slate-100 object-contain" />
                <p className="text-badge leading-snug break-words text-slate-600">{ph.caption} <span className="text-slate-400">· {d(ph.recordedOn)}</span></p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
