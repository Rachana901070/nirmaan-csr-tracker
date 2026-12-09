// One project on the Projects page as a compact, expandable row (E1, replaces the large card).
// Collapsed: name with a subtle vertical › program line, location and a thin progress bar. A project that isn't Active
// gets a small state badge beside its name (the separate State column was removed: it was empty for every Active project). Expanded: Operations Manager, dates, updates, donors with their links, and every management action
// (milestones and planned activities, edit details, link donors, delete, archive, restore).
// A native <details> element: keyboard and screen-reader friendly with no JavaScript, and it stays open across the
// refresh that follows a save (React keeps the element's own open state because the page never sets it).
import Link from "next/link";
import { dbDateKey, formatDate } from "@/lib/freshness";
import { PROJECT_STATE_LABELS } from "@/lib/validation";
import type { ProjectListRow } from "@/lib/projects-list";
import { selectableHierarchy, type VerticalOption } from "@/lib/hierarchy/hierarchy";
import { LinkDonorForm } from "@/components/setup/link-donor-form";
import { EditProjectForm } from "@/components/setup/edit-project-form";
import { DonorLinkRow } from "@/components/setup/donor-link-row";
import { ConfirmAction } from "@/components/removal/confirm-action";
import { HierarchyLabel } from "@/components/hierarchy/hierarchy-label";
import { displayName } from "@/components/shell/nav-config";
import { progressPercent } from "@/lib/progress";
import { IconChevronRight, IconListChecks } from "@/components/ui/icons";

const STATE_BADGE = {
  ON_HOLD: "border-amber-200 bg-amber-50 text-amber-800",
  COMPLETED: "border-sky-200 bg-sky-50 text-sky-800",
  ARCHIVED: "border-slate-200 bg-slate-100 text-slate-600",
} as const;

type Props = {
  p: ProjectListRow;
  donors: { id: string; name: string }[];
  opsManagers: { id: string; name: string }[];
  tree: VerticalOption[];
  hrefAfter: (done: string) => string; // keeps the current filters after a delete, archive or restore
};

export function ProjectRow({ p, donors, opsManagers, tree, hrefAfter }: Props) {
  const linked = new Set(p.donors.map((d) => d.donor.id));
  const archived = p.state === "ARCHIVED";
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const pct = progressPercent(p.completedCount, p.milestoneCount);
  const muted = archived || p.state === "ON_HOLD";
  const bar = muted ? "bg-slate-400" : p.atRiskCount > 0 ? "bg-amber-500" : "bg-emerald-500";

  return (
    <li>
      <details className="group/row">
        <summary className="grid cursor-pointer list-none grid-cols-[1rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 px-4 py-2.5 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand md:grid-cols-[1rem_minmax(0,2fr)_minmax(0,1.1fr)_minmax(8rem,12rem)] [&::-webkit-details-marker]:hidden">
          <IconChevronRight size={16} aria-hidden="true" className="text-slate-400 transition-transform duration-150 group-open/row:rotate-90 motion-reduce:transition-none" />
          <div className="min-w-0">
            <p className={`text-item font-medium break-words lg:max-xl:text-[17px] ${archived ? "text-slate-500" : "text-slate-900"}`}>
              {p.name}
              {p.state !== "ACTIVE" && (
                <span className={`ml-2 inline-block rounded-full border px-1.5 py-px align-middle text-badge font-medium ${STATE_BADGE[p.state]}`}>
                  {PROJECT_STATE_LABELS[p.state]}
                </span>
              )}
            </p>
            <HierarchyLabel program={p.program} className="block truncate text-meta text-slate-500" />
          </div>
          <div className="col-start-2 min-w-0 md:col-start-auto">
            <p className="truncate text-meta text-slate-600 md:text-table" title={p.location}>
              <span className="sr-only">Location: </span>{p.location}
            </p>
            {/* Linked donors (portal refinements, section 4): one line, cut with "…" when long; the full list is in the title and the open row. */}
            <p className="truncate text-meta text-slate-500" title={p.donors.map((d) => d.donor.name).join(", ")}>
              <span className="sr-only">Donors: </span>
              {p.donors.length === 0 ? <span className="text-amber-700">No donor linked</span> : p.donors.map((d) => d.donor.name).join(", ")}
            </p>
          </div>
          <div className="col-start-2 flex items-center gap-2 md:col-start-auto">
            {pct === null ? (
              <span className="text-meta text-slate-400">No milestones yet</span>
            ) : (
              <>
                <span className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-200 md:flex-1" role="progressbar"
                  aria-label={`${p.completedCount} of ${p.milestoneCount} milestones completed${p.atRiskCount ? `, ${p.atRiskCount} at risk or delayed` : ""}`}
                  aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                  <span className={`block h-full rounded-full ${bar}`} style={{ width: `${pct}%` }} />
                </span>
                <span className="shrink-0 text-meta tabular-nums text-slate-600">{p.completedCount}/{p.milestoneCount}</span>
              </>
            )}
          </div>
        </summary>

        <div className="space-y-4 border-t border-slate-100 bg-slate-50/50 px-4 py-4 md:pl-11">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-body xl:grid-cols-4">
            <Detail label="Operations Manager">{displayName(p.operationsManager.name)}</Detail>
            <Detail label="Dates">{formatDate(p.startDate)} to {formatDate(p.endDate)}</Detail>
            <Detail label="Progress updates">{p.updateCount}</Detail>
            <Detail label="Milestones">
              {p.milestoneCount === 0 ? "None yet" : `${p.completedCount} of ${p.milestoneCount} completed${p.atRiskCount ? `, ${p.atRiskCount} at risk or delayed` : ""}`}
            </Detail>
          </dl>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {/* Decision ms-1: Partnerships manage milestones and planned activities on the project's own page. */}
            <Link href={`/partnerships/projects/${p.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-label font-medium text-brand-strong shadow-sm transition-colors hover:bg-brand-soft">
              <IconListChecks size={16} />
              {p.milestoneCount === 0 ? (archived ? "Milestones" : "Add milestones and planned activities") : `Milestones and planned activities (${p.milestoneCount})`}
              <IconChevronRight size={14} />
            </Link>
            {archived && <span className="text-meta text-slate-500">Archived projects are read-only.</span>}
          </div>

          <section aria-label={`Donors of ${p.name}`} className="space-y-2">
            <h3 className="text-meta font-semibold uppercase tracking-wide text-slate-500">Donors</h3>
            {p.donors.length === 0 ? (
              <p className="text-body text-amber-800">None yet. A donor update can&apos;t include this project until a donor is linked.</p>
            ) : archived ? (
              <p className="text-body text-slate-700">{p.donors.map((d) => d.donor.name).join(", ")}</p>
            ) : (
              <ul className="space-y-2">
                {p.donors.map((d) => (
                  <DonorLinkRow key={d.id} projectId={p.id} projectName={p.name} donorId={d.donor.id} donorName={d.donor.name}
                    reportingFrequency={d.reportingFrequency} nextUpdateDue={d.nextUpdateDue ? dbDateKey(d.nextUpdateDue) : ""} />
                ))}
              </ul>
            )}
            {!archived && (
              // Collapsed by default so an open project stays compact; the form and its checks are unchanged.
              <details className="group/link rounded-xl border border-slate-200/70 bg-white">
                <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-3 py-2 text-label font-medium text-brand-strong hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
                  <IconChevronRight size={14} aria-hidden="true" className="text-slate-400 transition-transform duration-150 group-open/link:rotate-90 motion-reduce:transition-none" />
                  Link to a donor
                </summary>
                <div className="border-t border-slate-100 px-3 py-3">
                  <LinkDonorForm inCollapsible projectId={p.id} donors={donors.filter((d) => !linked.has(d.id))} />
                </div>
              </details>
            )}
          </section>

          <div className="flex flex-wrap items-start gap-x-4 gap-y-2 border-t border-slate-200/70 pt-3">
            {archived ? (
              <ConfirmAction tone="neutral" label="Restore" question={`Restore "${p.name}" as an Active project?`}
                consequences={["It shows again on the Ops home, the status view, alerts and new donor updates."]}
                confirmLabel="Restore project" url={`/api/projects/${p.id}`} method="PATCH" payload={{ state: "ACTIVE" }}
                doneHref={hrefAfter("project-restored")} />
            ) : (
              <>
                <EditProjectForm projectId={p.id} opsManagers={opsManagers} tree={selectableHierarchy(tree, p.programId)}
                  initial={{ name: p.name, verticalId: tree.find((v) => v.programs.some((x) => x.id === p.programId))?.id ?? "", programId: p.programId, location: p.location, startDate: dbDateKey(p.startDate),
                    endDate: dbDateKey(p.endDate), operationsManagerId: p.operationsManagerId, state: p.state }} />
                {p.updateCount === 0 ? (
                  <ConfirmAction label="Delete project" question={`Delete project "${p.name}"?`}
                    consequences={[
                      `Its ${plural(p.milestoneCount, "milestone")} (none has progress updates) and ${plural(p.donors.length, "donor link")} are deleted with it.`,
                      "This can't be undone. A copy of the details is kept in the audit log.",
                    ]}
                    confirmLabel="Delete project" url={`/api/projects/${p.id}`} method="DELETE" doneHref={hrefAfter("project-deleted")} />
                ) : (
                  <ConfirmAction tone="neutral" label="Archive project" question={`Archive project "${p.name}"?`}
                    consequences={[
                      `It has ${plural(p.updateCount, "progress update")}, so it is archived instead of deleted.`,
                      "It disappears from the Ops home, the status view, alerts and new donor updates, and becomes read-only.",
                      "Donor updates already generated or sent are unchanged. You can restore it at any time.",
                    ]}
                    confirmLabel="Archive project" url={`/api/projects/${p.id}`} method="PATCH" payload={{ state: "ARCHIVED" }}
                    doneHref={hrefAfter("project-archived")} />
                )}
              </>
            )}
          </div>
        </div>
      </details>
    </li>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-meta text-slate-500">{label}</dt>
      <dd className="text-slate-800">{children}</dd>
    </div>
  );
}
