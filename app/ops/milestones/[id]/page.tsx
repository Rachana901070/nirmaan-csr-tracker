// Update screen for one milestone (plan T8). Only the project's assigned Operations Manager gets here.
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccessError, ConflictError, requireMilestoneRecorder, requirePageUser } from "@/lib/access";
import { getMilestoneStatuses } from "@/lib/status";
import { db } from "@/lib/db";
import { formatDate, formatDateTime, formatDue } from "@/lib/freshness";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { programLabel } from "@/lib/hierarchy/types";
import { StatusBadge } from "@/components/status-badge";
import { UpdateForm } from "@/components/ops/update-form";
import { PlannedActivities } from "@/components/milestones/planned-activities";
import { config } from "@/lib/config";
import { EvidenceGallery } from "@/components/evidence/evidence-gallery";

export const metadata = { title: "Record progress" };

export const dynamic = "force-dynamic";

export default async function MilestoneUpdatePage({ params }: PageProps<"/ops/milestones/[id]">) {
  const user = await requirePageUser("OPERATIONS_MANAGER");
  const { id } = await params;

  // Same check as the API: not found, or not your project -> 404 (don't reveal other projects).
  let projectId: string;
  try {
    ({ projectId } = await requireMilestoneRecorder(user, id));
  } catch (error) {
    if (error instanceof AccessError || error instanceof ConflictError) notFound(); // ConflictError: archived project (R1)
    throw error;
  }

  const row = (await getMilestoneStatuses({ projectId, activeProjectsOnly: false })).find((r) => r.milestone.id === id);
  if (!row) notFound();
  const { milestone, project, latest, freshness } = row;
  const correctedFrom = latest?.isCorrection
    ? await db.progressUpdate.findFirst({ where: { correctedBy: { some: { id: latest.id } } }, select: { note: true } })
    : null;

  return (
    <AppShell user={user} width="narrow">
      <div className="space-y-5">
        <PageHeader
          back={{ href: "/ops", label: "My milestones" }}
          eyebrow={`${programLabel(project.program)} › ${project.name}`}
          title={milestone.title}
          description={
            <>
              Planned for {formatDate(milestone.plannedDueDate)}
              {latest?.status !== "COMPLETED" && ` · ${formatDue(freshness)}`}
            </>
          }
        />

        <section className="rounded-2xl border border-slate-200/70 bg-white shadow-card p-3 text-sm" aria-label="Current status">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">Now</span>
            <StatusBadge status={latest?.status ?? null} />
          </div>
          {latest ? (
            <>
              <p className="mt-2 break-words">{latest.note}</p>
              {latest.expectedCompletionDate && (
                <p className="mt-1 text-xs">Expected by {formatDate(latest.expectedCompletionDate)}</p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">
                {formatDateTime(latest.recordedAt)} · {latest.recordedByName}
                {latest.isCorrection ? " · correction" : ""}
              </p>
              {correctedFrom && (
                <p className="mt-1 text-xs text-muted-foreground line-through">{correctedFrom.note}</p>
              )}
              {latest.evidence.length > 0 && (
                <div className="mt-3">
                  <EvidenceGallery items={latest.evidence} canDelete />
                </div>
              )}
            </>
          ) : (
            <p className="mt-2 text-muted-foreground">No update yet.</p>
          )}
          <Link href={`/milestones/${milestone.id}/history`} className="mt-2 inline-block py-1 text-xs underline underline-offset-4">
            Full history ›
          </Link>
        </section>

        {/* Decisions ms-4, ms-7: the plan set by Partnerships, read-only here; separate from "Activities done" below. */}
        <PlannedActivities items={milestone.plannedActivities} variant="section" />

        <UpdateForm
          milestoneId={milestone.id}
          milestoneTitle={milestone.title}
          currentStatus={latest?.status ?? null}
          latestEntryId={latest?.id ?? null}
          aiEnabled={config.ai.enabled}
          voiceEnabled={config.ai.enabled && config.voice.enabled}
          voiceMaxSeconds={config.voice.maxSeconds}
        />
      </div>
    </AppShell>
  );
}
