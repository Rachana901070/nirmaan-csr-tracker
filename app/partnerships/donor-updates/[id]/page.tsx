// Donor update review (T10 draft view + T11 review): report, actions, sources and audit trail.
// Visual reports (Partnerships refinements) show the same VisualReport component as the export page. "Built from recorded
// entries" and "Audit trail" are internal and collapsed by default; they never appear on the export page.
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/access";
import { formatDate, formatDateTime } from "@/lib/freshness";
import { STATUS_LABELS } from "@/lib/validation/common";
import { newerUpdatesSince } from "@/lib/donor-update/workflow";
import { config } from "@/lib/config";
import { getMilestoneStatuses } from "@/lib/status";
import { FreshnessFlags } from "@/components/freshness-flags";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { DonorUpdateBody } from "@/components/donor-update/donor-update-body";
import { ReviewPanel } from "@/components/donor-update/review-panel";
import { ConfirmAction } from "@/components/removal/confirm-action";
import { VisualReport } from "@/components/report/visual-report";
import { AccordionSection } from "@/components/ui/accordion-section";
import { IconClock, IconListChecks } from "@/components/ui/icons";
import { asReportContent } from "@/lib/donor-update/report-types";
import { photoOptions } from "@/lib/donor-update/scope";
import type { DonorUpdateStatus } from "@/generated/prisma/enums";

export const metadata = { title: "Donor update" };

export const dynamic = "force-dynamic";

const STEPS: DonorUpdateStatus[] = ["DRAFT", "APPROVED", "SENT"];
const ACTION_LABELS: Record<string, string> = {
  create: "Draft created from the record",
  edit: "Wording edited",
  edit_returned_to_draft: "Edited after approval: returned to draft",
  approve: "Approved",
  regenerate: "Rebuilt from the latest record",
  mark_sent: "Marked as sent",
  ai_draft_used: "AI's draft used (needs approval)",
};

export default async function DonorUpdatePage({ params }: PageProps<"/partnerships/donor-updates/[id]">) {
  const user = await requirePageUser("PARTNERSHIPS");
  const { id } = await params;
  const du = await db.donorUpdate.findUnique({
    where: { id },
    include: {
      donor: { select: { name: true, contactEmail: true } },
      createdBy: { select: { name: true } },
      approvedBy: { select: { name: true } },
      sources: {
        include: {
          progressUpdate: {
            select: {
              id: true,
              status: true,
              recordedAt: true,
              recordedBy: { select: { name: true } },
              milestone: { select: { title: true, project: { select: { name: true } } } },
            },
          },
        },
      },
    },
  });
  if (!du) notFound();

  const content = asReportContent(du.content);
  const scopeIds = content ? new Set(content.projects.map((p) => p.id)) : null;
  const [newer, auditRows, allRows, options] = await Promise.all([
    du.status === "SENT" ? Promise.resolve(0) : newerUpdatesSince(du),
    db.auditLog.findMany({
      where: { entityType: "DonorUpdate", entityId: du.id },
      orderBy: { createdAt: "asc" },
      select: { id: true, action: true, createdAt: true, actor: { select: { name: true } } },
    }),
    // T16: today's freshness of this donor's milestones, so outdated facts aren't approved unknowingly.
    du.status === "SENT" ? Promise.resolve([]) : getMilestoneStatuses({ donorId: du.donorId }),
    content && du.status !== "SENT" ? photoOptions(content, du.periodEnd, du.generatedAt) : Promise.resolve(new Map()),
  ]);
  // Only the projects this report covers (R1).
  const rows = scopeIds ? allRows.filter((r) => scopeIds.has(r.project.id)) : allRows;
  const freshnessByUpdate = new Map(rows.flatMap((r) => (r.latest ? [[r.latest.id, r.freshness] as const] : [])));
  // Stale, or never updated and already past its due date. A future milestone with no update yet is normal.
  const outdated = rows.filter((r) => r.freshness.isStale || (!r.latest && r.freshness.isOverdue));
  const sources = du.sources
    .map((s) => s.progressUpdate)
    .sort((a, b) => a.milestone.project.name.localeCompare(b.milestone.project.name) || a.milestone.title.localeCompare(b.milestone.title));
  const stepIndex = STEPS.indexOf(du.status === "REVIEWED" ? "DRAFT" : du.status);

  return (
    <AppShell user={user} width="wide">
      <div className="space-y-5">
        <PageHeader
          back={{ href: "/partnerships", label: "Donor updates" }}
          eyebrow={du.donor.name}
          title={du.title}
          description={
            <>
              {formatDate(du.periodStart)} to {formatDate(du.periodEnd)} ·{" "}
              {content ? (du.allLinked ? `all linked projects (${content.projects.length})` : `${content.projects.length} chosen project${content.projects.length === 1 ? "" : "s"}`) : "all linked projects"} · built {formatDateTime(du.generatedAt)}
              {du.approvedBy && du.approvedAt ? ` · approved by ${du.approvedBy.name}, ${formatDateTime(du.approvedAt)}` : ""}
              {du.sentAt ? ` · sent ${formatDateTime(du.sentAt)} to ${du.sentTo}` : ""}
            </>
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <ol className="flex flex-wrap gap-2 text-xs" aria-label="Progress">
              {STEPS.map((s, i) => (
                <li
                  key={s}
                  aria-current={i === stepIndex ? "step" : undefined}
                  className={`rounded-full px-2.5 py-1 font-medium ${
                    i < stepIndex ? "bg-emerald-50 text-emerald-800" : i === stepIndex ? "bg-brand text-white" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {i < stepIndex ? "✓ " : ""}
                  {s.charAt(0) + s.slice(1).toLowerCase()}
                </li>
              ))}
            </ol>
            {du.aiDrafted && (
              <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-900">
                Wording drafted with AI from the recorded entries
              </span>
            )}
          </div>
        </PageHeader>

        {outdated.length > 0 && (
          <section role="note" aria-labelledby="outdated" className="rounded-xl border border-orange-300 bg-orange-50 p-3 text-sm text-orange-950">
            <h2 id="outdated" className="font-medium">
              {outdated.length} milestone{outdated.length === 1 ? " has" : "s have"} no recent update. Check with the Operations
              Manager before approving.
            </h2>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
              {outdated.map((r) => (
                <li key={r.milestone.id}>
                  {r.milestone.title} ({r.project.name}, {r.project.operationsManagerName}):{" "}
                  {r.latest ? `last updated ${formatDateTime(r.latest.recordedAt)}, ${r.freshness.daysSinceUpdate} days ago` : "no update recorded yet"}
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <article className="h-fit rounded-2xl border border-slate-200/70 bg-white shadow-card p-4" aria-label="Preview">
            <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Preview{content ? "" : " (text report made before visual reports)"}</p>
            {content ? <VisualReport content={content} title={du.title} /> : <DonorUpdateBody body={du.body} />}
          </article>

          {/* On a phone the actions and the "newer updates" notice come first; on a wide screen they sit on the right. */}
          <div className="order-first lg:order-last">
            <ReviewPanel
              key={du.version} // fresh form state after every saved change
              id={du.id}
              status={du.status}
              version={du.version}
              title={du.title}
              body={du.body}
              newerUpdates={newer}
              defaultRecipient={du.sentTo ?? du.donor.contactEmail}
              aiEnabled={config.ai.enabled}
              report={
                content
                  ? {
                      intro: content.intro,
                      projects: content.projects.map((p) => ({ id: p.id, name: p.name, narrative: p.narrative, photoIds: p.photos.map((ph) => ph.id) })),
                      photoOptions: Object.fromEntries(options),
                    }
                  : undefined
              }
            />
            {(du.status === "DRAFT" || du.status === "REVIEWED") && (
              <div className="mt-3">
                <ConfirmAction
                  label="Discard this draft"
                  question={`Discard "${du.title}"?`}
                  consequences={[
                    "It hasn't been approved or sent, so no donor record is lost.",
                    "The progress updates it was built from are not affected.",
                    "This can't be undone. A copy of the text is kept in the audit log.",
                  ]}
                  confirmLabel="Discard draft"
                  url={`/api/donor-updates/${du.id}`}
                  method="DELETE"
                  doneHref="/partnerships?done=draft-discarded"
                />
              </div>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <AccordionSection id="sources" title={`Built from ${sources.length} recorded entr${sources.length === 1 ? "y" : "ies"}`} icon={<IconListChecks size={18} />}
            description="Internal: the progress updates this report was built from. Not part of the export." bodyClassName="p-0">
            <ul className="divide-y divide-slate-100 text-sm">
              {sources.map((s) => (
                <li key={s.id} className="px-4 py-2">
                  <p className="font-medium">
                    {s.milestone.title} <span className="font-normal text-muted-foreground">· {s.milestone.project.name}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {STATUS_LABELS[s.status]} · {formatDateTime(s.recordedAt)} · {s.recordedBy.name}
                  </p>
                  {freshnessByUpdate.get(s.id) && <FreshnessFlags freshness={freshnessByUpdate.get(s.id)!} className="mt-1" />}
                </li>
              ))}
              {sources.length === 0 && <li className="px-4 py-3 text-sm text-muted-foreground">No recorded entries are linked.</li>}
            </ul>
          </AccordionSection>

          <AccordionSection id="audit" title="Audit trail" count={auditRows.length} icon={<IconClock size={18} />}
            description="Internal: every action on this report, with who and when. Not part of the export." bodyClassName="p-0">
            <ol className="divide-y divide-slate-100 text-sm">
              {auditRows.map((a) => (
                <li key={a.id} className="px-4 py-2">
                  <p className="font-medium">{ACTION_LABELS[a.action] ?? a.action}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(a.createdAt)} · {a.actor?.name ?? "System"}
                  </p>
                </li>
              ))}
            </ol>
          </AccordionSection>
        </div>
      </div>
    </AppShell>
  );
}
