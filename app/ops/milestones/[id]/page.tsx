import { config } from "@/lib/config";
// Update screen for one milestone (plan T8). Only the project's assigned Operations Manager gets here.
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccessError, ConflictError, requireMilestoneWriter, requirePageUser } from "@/lib/access";
import { getMilestoneStatuses } from "@/lib/status";
import { db } from "@/lib/db";
import { formatDate, formatDateTime, formatDue } from "@/lib/freshness";
import { AppHeader } from "@/components/app-header";
import { StatusBadge } from "@/components/status-badge";
import { UpdateForm } from "@/components/ops/update-form";

export const dynamic = "force-dynamic";

export default async function MilestoneUpdatePage({ params }: PageProps<"/ops/milestones/[id]">) {
  const user = await requirePageUser("OPERATIONS_MANAGER");
  const { id } = await params;

  // Same check as the API: not found, or not your project -> 404 (don't reveal other projects).
  let projectId: string;
  try {
    ({ projectId } = await requireMilestoneWriter(user, id));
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
    <>
      <AppHeader user={user} />
      <main className="mx-auto w-full max-w-md space-y-5 px-4 py-5">
        <Link href="/ops" className="text-sm underline underline-offset-4">
          ← My milestones
        </Link>

        <div>
          <p className="text-xs text-muted-foreground">{project.name}</p>
          <h1 className="text-xl font-semibold leading-snug">{milestone.title}</h1>
          <p className="mt-1 text-sm text-slate-700">
            Planned for {formatDate(milestone.plannedDueDate)}
            {latest?.status !== "COMPLETED" && ` · ${formatDue(freshness)}`}
          </p>
        </div>

        <section className="rounded-xl border bg-slate-50 p-3 text-sm" aria-label="Current status">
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
            </>
          ) : (
            <p className="mt-2 text-muted-foreground">No update yet.</p>
          )}
          <Link href={`/milestones/${milestone.id}/history`} className="mt-2 inline-block py-1 text-xs underline underline-offset-4">
            Full history ›
          </Link>
        </section>

        <UpdateForm
          milestoneId={milestone.id}
          milestoneTitle={milestone.title}
          currentStatus={latest?.status ?? null}
          latestEntryId={latest?.id ?? null}
          aiEnabled={config.ai.enabled}
        />
      </main>
    </>
  );
}