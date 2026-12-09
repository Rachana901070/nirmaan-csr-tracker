// The Operations Manager project report (portal refinements, section 10). One component for the on-screen preview and the
// A4 PDF, so both show the same thing. Renders only the frozen snapshot (OpsReportContent): every number, bar and table comes
// from recorded entries; nothing is calculated from live data here and nothing is invented. No donor information at all.
// Charts are plain CSS and inline SVG, like the donor report: they print reliably and need no chart library.
import { formatDate } from "@/lib/freshness";
import { statusLabel } from "@/lib/donor-update/report";
import { STATUS_LABELS } from "@/lib/validation/common";
import type { OpsProjectSection, OpsReportContent } from "@/lib/ops-report/types";
import { CHIP, Ring, StatusBar } from "@/components/report/visual-report";
import { BrandMark } from "@/components/brand/brand-mark";

const d = (key: string | null) => (key ? formatDate(new Date(`${key}T00:00:00Z`)) : "");
const STATE_NOW: Record<OpsProjectSection["stateNow"], string> = { ACTIVE: "Active", ON_HOLD: "On hold", COMPLETED: "Completed", ARCHIVED: "Archived" };

export type OpsReportMode = "screen" | "print";

export function OpsVisualReport({ content, mode = "screen" }: { content: OpsReportContent; mode?: OpsReportMode }) {
  const single = content.projects.length === 1;
  return (
    <article className="visual-report ops-report space-y-6 text-slate-800" data-mode={mode} aria-label={`Project progress report ${content.reference}`}>
      <Header content={content} />
      <Overview content={content} single={single} />
      {content.projects.map((p, i) => (
        <ProjectBlock key={p.id} p={p} index={i} total={content.projects.length} c={content} mode={mode} />
      ))}
      <footer className="report-block report-footnote space-y-1 border-t border-slate-200 pt-3 text-badge leading-relaxed text-slate-500">
        <p>
          Internal report {content.reference}. Built from progress recorded in the Nirmaan CSR Portal. Statuses are as of {d(content.asOf)};
          &quot;during the period&quot; covers only updates recorded from {d(content.periodStart)} to {d(content.periodEnd)}. Completion is
          completed milestones divided by all milestones. The source evidence file with the same reference lists every record used.
        </p>
        {content.notes.map((n) => <p key={n}>{n}</p>)}
      </footer>
    </article>
  );
}

function Header({ content: c }: { content: OpsReportContent }) {
  return (
    <header className="report-header border-b-2 border-brand pb-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <BrandMark height={44} subtitle="Project progress report" />
        <div className="text-right">
          <span className="inline-flex items-center rounded-md bg-slate-900 px-2 py-0.5 text-badge font-semibold uppercase tracking-[0.12em] text-white">Internal</span>
          <p className="mt-1 font-mono text-xs text-slate-600">{c.reference}</p>
        </div>
      </div>
      <h1 className="mt-4 text-xl font-semibold leading-snug text-slate-900 sm:text-2xl">
        Project Progress Report{c.projects.length === 1 ? `: ${c.projects[0].name}` : ""}
      </h1>
      <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
        <dt className="text-slate-500">Prepared by</dt>
        <dd>{c.ownerName}, Operations Manager</dd>
        <dt className="text-slate-500">{c.projects.length === 1 ? "Project" : `Projects (${c.projects.length})`}</dt>
        <dd className="min-w-0 break-words">{c.allAssigned ? "All assigned projects: " : ""}{c.projects.map((p) => p.name).join(" · ")}</dd>
        <dt className="text-slate-500">Reporting period</dt>
        <dd>{d(c.periodStart)} to {d(c.periodEnd)}</dd>
        <dt className="text-slate-500">Generated</dt>
        <dd>{d(c.generatedOn)} · statuses as of {d(c.asOf)}</dd>
      </dl>
    </header>
  );
}

function Overview({ content: c, single }: { content: OpsReportContent; single: boolean }) {
  const o = c.overview;
  const kpis: { label: string; value: string; tone?: string }[] = [
    ...(single ? [] : [{ label: "Projects", value: String(o.projects) }]),
    { label: "Milestones", value: String(o.milestones) },
    { label: "Completed", value: String(o.completed), tone: "text-sky-800" },
    { label: "Completion", value: o.percent === null ? "–" : `${o.percent}%` },
    { label: STATUS_LABELS.ON_TRACK, value: String(o.statusCounts.ON_TRACK), tone: "text-emerald-800" },
    { label: STATUS_LABELS.DELAYED, value: String(o.statusCounts.DELAYED), tone: o.statusCounts.DELAYED ? "text-red-700" : undefined },
    { label: STATUS_LABELS.AT_RISK, value: String(o.statusCounts.AT_RISK), tone: o.statusCounts.AT_RISK ? "text-amber-700" : undefined },
    { label: "Overdue", value: String(o.overdue), tone: o.overdue ? "text-red-700" : undefined },
    { label: "Not started or no update", value: String(o.statusCounts.NOT_STARTED + o.statusCounts.NO_UPDATE) },
    { label: "Updates in period", value: String(o.updatesInPeriod) },
  ];
  return (
    <section aria-labelledby="ops-overview" className="report-block space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="ops-overview" className="text-base font-semibold text-slate-900">{single ? "Project at a glance" : "Portfolio overview"}</h2>
        <p className="text-xs text-slate-500">Status as of {d(c.asOf)}</p>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2">
            <dt className="text-badge leading-tight text-slate-500">{k.label}</dt>
            <dd className={`text-lg font-semibold tabular-nums ${k.tone ?? "text-slate-900"}`}>{k.value}</dd>
          </div>
        ))}
      </dl>
      {o.milestones > 0 && <StatusBar metrics={o} label="Milestone status across the report" />}
      <p className="text-sm leading-relaxed">{c.intro}</p>
      {!single && <Comparison projects={c.projects} />}
    </section>
  );
}

/** Per project: completed share, attention count and updates in the period. Only for reports with several projects. */
function Comparison({ projects }: { projects: OpsProjectSection[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[30rem] table-fixed border-collapse text-left text-xs">
        <colgroup><col className="w-[34%]" /><col /><col className="w-[13%]" /><col className="w-[13%]" /></colgroup>
        <thead>
          <tr className="border-b border-slate-200 text-badge uppercase tracking-wide text-slate-500">
            <th className="py-1.5 pr-2 font-medium">Project</th>
            <th className="py-1.5 pr-2 font-medium">Milestones completed</th>
            <th className="py-1.5 pr-2 text-right font-medium">Attention</th>
            <th className="py-1.5 text-right font-medium">Updates</th>
          </tr>
        </thead>
        <tbody>
          {projects.map((p) => (
            <tr key={p.id} className="border-b border-slate-100">
              <td className="py-1.5 pr-2 font-medium break-words text-slate-900">{p.name}</td>
              <td className="py-1.5 pr-2">
                <span className="flex items-center gap-2">
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200" role="img" aria-label={`${p.metrics.completed} of ${p.metrics.milestones} completed`}>
                    <span className="block h-full rounded-full bg-sky-600" style={{ width: `${p.metrics.percent ?? 0}%` }} />
                  </span>
                  <span className="w-20 shrink-0 text-right tabular-nums text-slate-600">{p.metrics.completed}/{p.metrics.milestones} · {p.metrics.percent ?? 0}%</span>
                </span>
              </td>
              <td className={`py-1.5 pr-2 text-right tabular-nums ${p.metrics.needAttention ? "font-semibold text-amber-700" : "text-slate-600"}`}>{p.metrics.needAttention}</td>
              <td className="py-1.5 text-right tabular-nums text-slate-600">{p.metrics.updatesInPeriod}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Milestone timeline: the project's dates as a line, each milestone's planned due date (hollow), completion date (filled)
 * or expected date (amber), and the "as of" date. All from recorded dates; nothing is estimated.
 */
function Timeline({ p, asOf }: { p: OpsProjectSection; asOf: string }) {
  const keys = [p.startDate, p.endDate, asOf, ...p.milestones.flatMap((m) => [m.plannedDueDate, m.completedOn, m.expectedCompletionDate].filter(Boolean) as string[])];
  const min = Math.min(...keys.map((k) => Date.parse(k)));
  const max = Math.max(...keys.map((k) => Date.parse(k)));
  const span = Math.max(1, max - min);
  const x = (k: string) => `${(((Date.parse(k) - min) / span) * 100).toFixed(2)}%`;
  if (p.milestones.length === 0) return null;
  return (
    <div className="report-block space-y-2">
      <h3 className="text-sm font-semibold text-slate-900">Milestone timeline</h3>
      <div className="relative space-y-1.5 rounded-lg border border-slate-200 px-3 py-2.5">
        <div className="pointer-events-none absolute inset-y-2 left-[calc(35%+0.75rem)] right-3" aria-hidden="true">
          <span className="absolute inset-y-0 w-px bg-brand/60" style={{ left: x(asOf) }} />
        </div>
        {p.milestones.map((m) => (
          <div key={m.id} className="grid grid-cols-[35%_minmax(0,1fr)] items-center gap-2 text-badge">
            <span className="truncate text-slate-700" title={m.title}>{m.title}</span>
            <span className="relative h-3" role="img"
              aria-label={`${m.title}: planned ${d(m.plannedDueDate)}${m.completedOn ? `, completed ${d(m.completedOn)}` : m.expectedCompletionDate ? `, expected ${d(m.expectedCompletionDate)}` : ""}`}>
              <span className="absolute inset-x-0 top-1/2 h-px bg-slate-200" />
              <span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-slate-500 bg-white" style={{ left: x(m.plannedDueDate) }} />
              {m.completedOn && <span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-600" style={{ left: x(m.completedOn) }} />}
              {!m.completedOn && m.expectedCompletionDate && (
                <span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 bg-amber-500" style={{ left: x(m.expectedCompletionDate) }} />
              )}
            </span>
          </div>
        ))}
        <div className="grid grid-cols-[35%_minmax(0,1fr)] gap-2 pt-1 text-[10px] text-slate-500">
          <span />
          <span className="flex justify-between"><span>{d(new Date(min).toISOString().slice(0, 10))}</span><span>{d(new Date(max).toISOString().slice(0, 10))}</span></span>
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-badge text-slate-600" aria-hidden="true">
        <li className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full border-2 border-slate-500 bg-white" />Planned due</li>
        <li className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-sky-600" />Completed</li>
        <li className="inline-flex items-center gap-1.5"><span className="size-2.5 rotate-45 bg-amber-500" />Expected (revised)</li>
        <li className="inline-flex items-center gap-1.5"><span className="h-3 w-px bg-brand/60" />Status date ({d(asOf)})</li>
      </ul>
    </div>
  );
}

function ProjectBlock({ p, index, total, c, mode }: { p: OpsProjectSection; index: number; total: number; c: OpsReportContent; mode: OpsReportMode }) {
  const m = p.metrics;
  const recent = [...p.period].reverse();
  return (
    <section aria-labelledby={`ops-proj-${p.id}`} className={`report-project space-y-4 rounded-xl border border-slate-200 p-4 ${index > 0 ? "report-project-break" : ""}`}>
      <header className="report-block flex flex-wrap items-start gap-4">
        <Ring percent={m.percent} />
        <div className="min-w-[14rem] flex-1">
          {total > 1 && <p className="text-badge font-medium uppercase tracking-wide text-slate-500">Project {index + 1} of {total}</p>}
          <h2 id={`ops-proj-${p.id}`} className="text-lg font-semibold leading-snug break-words text-slate-900">{p.name}</h2>
          <p className="text-xs text-slate-600">{p.vertical} › {p.program} · {p.location}</p>
          <p className="text-xs text-slate-500">
            Project dates {d(p.startDate)} to {d(p.endDate)}
            {p.stateNow !== "ACTIVE" && <> · <span className="font-medium text-slate-700">Current state: {STATE_NOW[p.stateNow]}</span></>}
          </p>
        </div>
        <dl className="grid grid-cols-4 gap-2 text-center text-xs">
          <div className="rounded-lg bg-slate-50 px-2.5 py-1.5"><dt className="text-slate-500">Completed</dt><dd className="font-semibold tabular-nums text-slate-900">{m.completed}/{m.milestones}</dd></div>
          <div className="rounded-lg bg-slate-50 px-2.5 py-1.5"><dt className="text-slate-500">Attention</dt><dd className={`font-semibold tabular-nums ${m.needAttention ? "text-amber-700" : "text-slate-900"}`}>{m.needAttention}</dd></div>
          <div className="rounded-lg bg-slate-50 px-2.5 py-1.5"><dt className="text-slate-500">Overdue</dt><dd className={`font-semibold tabular-nums ${m.overdue ? "text-red-700" : "text-slate-900"}`}>{m.overdue}</dd></div>
          <div className="rounded-lg bg-slate-50 px-2.5 py-1.5"><dt className="text-slate-500">Updates</dt><dd className="font-semibold tabular-nums text-slate-900">{m.updatesInPeriod}</dd></div>
        </dl>
      </header>

      {m.milestones > 0 && <StatusBar metrics={m} label={`Milestone status for ${p.name}`} />}
      <p className="text-sm leading-relaxed">{p.narrative}</p>
      {m.updatesInPeriod === 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">No progress update was recorded for this project during the reporting period.</p>
      )}

      <Timeline p={p} asOf={c.asOf} />

      <div className="report-block space-y-2">
        <h3 className="text-sm font-semibold text-slate-900">Milestones <span className="font-normal text-slate-500">· as of {d(c.asOf)}</span></h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] table-fixed border-collapse text-left text-xs">
            <colgroup><col className="w-[32%]" /><col className="w-[16%]" /><col className="w-[20%]" /><col /></colgroup>
            <thead>
              <tr className="border-b border-slate-200 text-badge uppercase tracking-wide text-slate-500">
                <th className="py-1.5 pr-2 font-medium">Milestone</th>
                <th className="py-1.5 pr-2 font-medium">Status</th>
                <th className="py-1.5 pr-2 font-medium">Dates</th>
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
                    Planned {d(ms.plannedDueDate)}
                    {ms.completedOn && <span className="block text-sky-800">Completed {d(ms.completedOn)}</span>}
                    {ms.expectedCompletionDate && <span className="block text-amber-800">Expected {d(ms.expectedCompletionDate)}</span>}
                  </td>
                  <td className="py-1.5 break-words text-slate-700">
                    {ms.note ?? <span className="text-slate-400">No update recorded by {d(c.asOf)}</span>}
                    {ms.lastUpdated && <span className="block text-badge text-slate-500">{d(ms.lastUpdated)}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="report-two-col grid gap-4 md:grid-cols-2">
        <div className="report-block space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Key achievements <span className="font-normal text-slate-500">· during the period</span></h3>
          {p.achievements.length === 0 ? (
            <p className="text-xs text-slate-500">No milestone was completed during the period.</p>
          ) : (
            <ul className="space-y-1 text-xs">
              {p.achievements.map((a) => (
                <li key={a.updateId} className="flex gap-2"><span className="mt-1 size-2 shrink-0 rounded-full bg-sky-600" aria-hidden="true" />
                  <span><span className="font-medium text-slate-900">{a.milestoneTitle}</span> <span className="text-slate-500">· completed {d(a.completedOn)}</span></span></li>
              ))}
            </ul>
          )}
        </div>
        <div className="report-block space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Delayed or at risk</h3>
          {p.risks.length === 0 ? (
            <p className="text-xs text-slate-500">None. No milestone was delayed, at risk or overdue as of {d(c.asOf)}.</p>
          ) : (
            <ul className="space-y-2">
              {p.risks.map((r) => (
                <li key={r.milestoneTitle} className="rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2 text-xs">
                  <p className="font-medium text-slate-900">{r.milestoneTitle} <span className="font-normal text-amber-900">· {statusLabel(r.status)}{r.overdue ? ", overdue" : ""}</span></p>
                  <p className="text-slate-600">Planned {d(r.plannedDueDate)}{r.expectedCompletionDate ? ` · expected ${d(r.expectedCompletionDate)}` : ""}</p>
                  {r.reason && <p className="mt-0.5 break-words text-slate-700"><span className="font-medium">Recorded challenge:</span> {r.reason}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Planned and completed activities are listed separately: they are free text, so no percentage is calculated. */}
      <div className="report-two-col grid gap-4 md:grid-cols-2">
        <div className="report-block space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Activities completed <span className="font-normal text-slate-500">· as recorded in the period</span></h3>
          {p.completedActivities.length === 0 ? (
            <p className="text-xs text-slate-500">No activities were recorded on updates in this period.</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {p.completedActivities.map((a) => (
                <li key={a.updateId}><p className="text-badge text-slate-500">{d(a.recordedOn)} · {a.milestoneTitle}</p><p className="break-words whitespace-pre-line text-slate-800">{a.text}</p></li>
              ))}
            </ul>
          )}
        </div>
        <div className="report-block space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Planned activities <span className="font-normal text-slate-500">· open milestones</span></h3>
          {p.planned.length === 0 ? (
            <p className="text-xs text-slate-500">No planned activities are listed for open milestones.</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {p.planned.map((g) => (
                <li key={g.milestoneTitle}><p className="font-medium text-slate-900">{g.milestoneTitle}</p>
                  <ul className="list-disc pl-4 text-slate-700">{g.items.map((it, i) => <li key={i} className="break-words">{it}</li>)}</ul></li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="report-block space-y-2">
        <h3 className="text-sm font-semibold text-slate-900">Expected completion</h3>
        {p.nextSteps.length === 0 ? (
          <p className="text-xs text-slate-500">All milestones are completed.</p>
        ) : (
          <ul className="grid gap-1 text-xs sm:grid-cols-2">
            {p.nextSteps.map((n) => (
              <li key={n.milestoneTitle}><span className="font-medium text-slate-900">{n.milestoneTitle}</span> <span className="text-slate-500">· {n.dateKind === "expected" ? "expected" : "due"} {d(n.date)}</span></li>
            ))}
          </ul>
        )}
      </div>

      <div className="report-block space-y-2">
        <h3 className="text-sm font-semibold text-slate-900">Progress updates <span className="font-normal text-slate-500">· recorded in the period, newest first</span></h3>
        {recent.length === 0 ? (
          <p className="text-xs text-slate-500">None recorded between {d(c.periodStart)} and {d(c.periodEnd)}.</p>
        ) : (
          <ol className="space-y-2 border-l-2 border-slate-200 pl-3">
            {recent.map((e) => (
              <li key={e.id} className={`text-xs ${e.supersededBy ? "opacity-70" : ""}`}>
                <p className="text-badge text-slate-500">
                  {d(e.recordedOn)} · {e.milestoneTitle} · {STATUS_LABELS[e.status]}
                  {e.isCorrection ? " · correction" : ""}{e.aiAssisted ? " · AI-assisted" : ""}
                  {e.supersededBy && <span className="font-medium text-slate-700"> · corrected later</span>}
                </p>
                <p className="break-words whitespace-pre-line text-slate-800">{e.note}</p>
              </li>
            ))}
          </ol>
        )}
      </div>

      {p.photos.length > 0 && (
        <div className="report-block space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Photo evidence</h3>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {p.photos.map((ph) => (
              <li key={ph.id} className="report-photo space-y-1">
                {/* eslint-disable-next-line @next/next/no-img-element -- private photos come from an authenticated route that re-checks access */}
                <img src={`/api/evidence/${ph.id}${mode === "print" ? "" : "?size=thumb"}`} alt={ph.caption} loading={mode === "print" ? "eager" : "lazy"}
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
