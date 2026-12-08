// One project on the Projects page (Task 18c): a compact summary line that expands to the details and
// actions from Task 12 and Task 18b (donor links, edit, delete or archive or restore). Uses <details>,
// so it opens without JavaScript and stays open after a save refreshes the page.
import { dbDateKey, formatDate } from "@/lib/freshness";
import { PROJECT_STATE_LABELS } from "@/lib/validation";
import type { ProjectListRow } from "@/lib/projects-list";
import { LinkDonorForm } from "@/components/setup/link-donor-form";
import { EditProjectForm } from "@/components/setup/edit-project-form";
import { DonorLinkRow } from "@/components/setup/donor-link-row";
import { ConfirmAction } from "@/components/removal/confirm-action";

const STATE_STYLE = {
  ACTIVE: "bg-emerald-50 text-emerald-800",
  ON_HOLD: "bg-amber-50 text-amber-900",
  COMPLETED: "bg-sky-50 text-sky-800",
  ARCHIVED: "bg-slate-200 text-slate-800",
} as const;

type Props = {
  p: ProjectListRow;
  donors: { id: string; name: string }[];
  opsManagers: { id: string; name: string }[];
  hrefAfter: (done: string) => string; // keeps the current filters after a delete, archive or restore
};

export function ProjectCard({ p, donors, opsManagers, hrefAfter }: Props) {
  const linked = new Set(p.donors.map((d) => d.donor.id));
  const archived = p.state === "ARCHIVED";
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  return (
    <li>
      <details className="group rounded-xl border bg-white">
        <summary className="flex cursor-pointer list-none items-start gap-3 p-3 [&::-webkit-details-marker]:hidden">
          <span aria-hidden className="mt-0.5 text-muted-foreground transition-transform group-open:rotate-90">›</span>
          <span className="min-w-0 flex-1">
            <span className="flex items-start justify-between gap-2">
              <span className="min-w-0 font-semibold break-words">{p.name}</span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATE_STYLE[p.state]}`}>{PROJECT_STATE_LABELS[p.state]}</span>
            </span>
            <span className="block text-xs text-muted-foreground">
              {p.programme} · {p.location} · ends {formatDate(p.endDate)}
            </span>
            <span className="block text-xs text-muted-foreground">
              {p.operationsManager.name} · {plural(p.milestoneCount, "milestone")} · {plural(p.updateCount, "update")} ·{" "}
              {p.donors.length === 0 ? <span className="font-medium text-amber-800">no donor yet</span> : plural(p.donors.length, "donor")}
            </span>
          </span>
        </summary>

        <div className="space-y-3 border-t p-3">
          <p className="text-xs text-muted-foreground">
            {formatDate(p.startDate)} to {formatDate(p.endDate)}
            {p.milestoneCount === 0 ? " · the Operations Manager adds milestones" : ""}
            {archived ? " · archived projects are read-only" : ""}
          </p>

          <div className="space-y-1">
            <p className="text-sm font-medium">Donors</p>
            {p.donors.length === 0 ? (
              <p className="text-sm text-muted-foreground">None yet. A donor update can&apos;t include this project until a donor is linked.</p>
            ) : archived ? (
              <p className="text-sm">{p.donors.map((d) => d.donor.name).join(", ")}</p>
            ) : (
              <ul className="space-y-2">
                {p.donors.map((d) => (
                  <DonorLinkRow key={d.id} projectId={p.id} projectName={p.name} donorId={d.donor.id} donorName={d.donor.name}
                    reportingFrequency={d.reportingFrequency} nextUpdateDue={d.nextUpdateDue ? dbDateKey(d.nextUpdateDue) : ""} />
                ))}
              </ul>
            )}
          </div>
          {!archived && <LinkDonorForm projectId={p.id} donors={donors.filter((d) => !linked.has(d.id))} />}

          <div className="flex flex-wrap items-start gap-x-4 gap-y-2 border-t pt-2">
            {archived ? (
              <ConfirmAction tone="neutral" label="Restore" question={`Restore "${p.name}" as an Active project?`}
                consequences={["It shows again on the Ops home, the status view, alerts and new donor updates."]}
                confirmLabel="Restore project" url={`/api/projects/${p.id}`} method="PATCH" payload={{ state: "ACTIVE" }}
                doneHref={hrefAfter("project-restored")} />
            ) : (
              <>
                <EditProjectForm projectId={p.id} opsManagers={opsManagers}
                  initial={{ name: p.name, programme: p.programme, location: p.location, startDate: dbDateKey(p.startDate),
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
