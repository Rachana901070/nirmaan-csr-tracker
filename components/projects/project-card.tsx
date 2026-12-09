// One project on the Projects page (Task 18c, card design 19a.2): vertical icon and vertical › program line, status, location,
// milestone progress (calculated from completed milestones), first donor and Ops Manager. The "…" button
// opens the actions from Task 12 and Task 18b (donor links, edit, delete or archive or restore).
import { dbDateKey, formatDate } from "@/lib/freshness";
import { PROJECT_STATE_LABELS } from "@/lib/validation";
import type { ProjectListRow } from "@/lib/projects-list";
import { LinkDonorForm } from "@/components/setup/link-donor-form";
import { EditProjectForm } from "@/components/setup/edit-project-form";
import { DonorLinkRow } from "@/components/setup/donor-link-row";
import { ConfirmAction } from "@/components/removal/confirm-action";
import { VerticalIcon } from "@/components/ui/vertical-icon";
import { HierarchyLabel } from "@/components/hierarchy/hierarchy-label";
import { selectableHierarchy, type VerticalOption } from "@/lib/hierarchy/hierarchy";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Avatar } from "@/components/ui/avatar";
import Link from "next/link";
import { IconChevronRight, IconListChecks, IconMapPin, IconUser } from "@/components/ui/icons";
import { CardMenu } from "@/components/projects/card-menu";
import { displayName } from "@/components/shell/nav-config";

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
  tree: VerticalOption[];
  hrefAfter: (done: string) => string; // keeps the current filters after a delete, archive or restore
};

export function ProjectCard({ p, donors, opsManagers, tree, hrefAfter }: Props) {
  const linked = new Set(p.donors.map((d) => d.donor.id));
  const archived = p.state === "ARCHIVED";
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  return (
    <li className="group/card flex min-w-0 flex-col rounded-2xl border border-slate-200/70 bg-white shadow-card transition duration-200 hover:-translate-y-0.5 hover:shadow-card-hover">
      <div className="flex-1 space-y-5 p-4 sm:p-5">
        <div className="flex items-start gap-3 sm:gap-4">
          <span className="sm:hidden"><VerticalIcon vertical={p.program.vertical.slug} size="md" /></span>
          <span className="hidden sm:block"><VerticalIcon vertical={p.program.vertical.slug} size="lg" /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-col-reverse items-start gap-1.5 sm:flex-row sm:justify-between sm:gap-2">
              <h2 className="min-w-0 text-[17px] font-semibold leading-snug text-slate-900 break-words">{p.name}</h2>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${STATE_STYLE[p.state]}`}>{PROJECT_STATE_LABELS[p.state]}</span>
            </div>
            <HierarchyLabel program={p.program} className="mt-1 block text-xs font-medium text-slate-600" />
            <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-slate-600">
              <IconMapPin size={15} className="shrink-0 text-brand" />
              <span className="truncate">{p.location}</span>
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Ends {formatDate(p.endDate)}
            </p>
          </div>
        </div>

        <ProgressBar completed={p.completedCount} total={p.milestoneCount} atRisk={p.atRiskCount} muted={archived || p.state === "ON_HOLD"} />

        {/* Decision ms-1: Partnerships manage milestones and planned activities on the project's own page. */}
        <Link
          href={`/partnerships/projects/${p.id}`}
          className="relative z-10 -mt-2 inline-flex items-center gap-1.5 rounded-lg py-1 text-sm font-medium text-brand-strong hover:underline"
        >
          <IconListChecks size={16} />
          {p.milestoneCount === 0 ? (archived ? "Milestones" : "Add milestones") : `Milestones (${p.milestoneCount})`}
          <IconChevronRight size={14} />
        </Link>
      </div>

      <CardMenu
        label={p.name}
        footer={
          <div className="flex min-w-0 items-center gap-3 text-[13px] text-slate-700">
            {p.donors.length === 0 ? (
              <span className="font-medium text-amber-800">No donor linked yet</span>
            ) : (
              <span className="flex min-w-0 items-center gap-2" title={p.donors.map((d) => d.donor.name).join(", ")}>
                <Avatar name={p.donors[0].donor.name} size="sm" />
                <span className="truncate">{p.donors[0].donor.name.replace(/\s*\(fictional\)$/i, "")}</span>
                {p.donors.length > 1 && <span className="shrink-0 rounded-full bg-slate-100 px-1.5 text-[11px] text-slate-600">+{p.donors.length - 1}</span>}
              </span>
            )}
            <span className="h-5 w-px shrink-0 bg-slate-200" aria-hidden="true" />
            <span className="flex min-w-0 shrink-0 items-center gap-1.5">
              <IconUser size={16} className="shrink-0 text-slate-400" />
              <span className="truncate">{displayName(p.operationsManager.name)}</span>
            </span>
          </div>
        }
      >
        <div className="space-y-3 p-4">
          <p className="text-xs text-muted-foreground">
            {plural(p.updateCount, "progress update")} · {formatDate(p.startDate)} to {formatDate(p.endDate)}
            {p.milestoneCount === 0 ? " · no milestones yet" : ""}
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
      </CardMenu>
    </li>
  );
}
