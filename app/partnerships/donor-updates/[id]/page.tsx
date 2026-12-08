// Donor update review (T10 draft view + T11 review): text, actions, sources and audit trail.
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/access";
import { formatDate, formatDateTime } from "@/lib/freshness";
import { STATUS_LABELS } from "@/lib/validation/common";
import { newerUpdatesSince } from "@/lib/donor-update/workflow";
import { config } from "@/lib/config";
import { AppHeader } from "@/components/app-header";
import { DonorUpdateBody } from "@/components/donor-update/donor-update-body";
import { ReviewPanel } from "@/components/donor-update/review-panel";
import type { DonorUpdateStatus } from "@/generated/prisma/enums";

export const dynamic = "force-dynamic";

const STEPS: DonorUpdateStatus[] = ["DRAFT", "APPROVED", "SENT"];
const ACTION_LABELS: Record<string, string> = {
  create: "Draft created from the record",
  edit: "Wording edited",
  edit_returned_to_draft: "Edited after approval: returned to draft",
  approve: "Approved",
  regenerate: "Rebuilt from the latest record",
  mark_sent: "Marked as sent",
  ai_draft_used: "Gemini's draft used (needs approval)",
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

  const [newer, auditRows] = await Promise.all([
    du.status === "SENT" ? Promise.resolve(0) : newerUpdatesSince(du),
    db.auditLog.findMany({
      where: { entityType: "DonorUpdate", entityId: du.id },
      orderBy: { createdAt: "asc" },
      select: { id: true, action: true, createdAt: true, actor: { select: { name: true } } },
    }),
  ]);
  const sources = du.sources
    .map((s) => s.progressUpdate)
    .sort((a, b) => a.milestone.project.name.localeCompare(b.milestone.project.name) || a.milestone.title.localeCompare(b.milestone.title));
  const stepIndex = STEPS.indexOf(du.status === "REVIEWED" ? "DRAFT" : du.status);

  return (
    <>
      <AppHeader user={user} active="/partnerships" />
      <main className="mx-auto w-full max-w-5xl space-y-5 px-4 py-5">
        <Link href="/partnerships" className="text-sm underline underline-offset-4">
          ← Donor updates
        </Link>

        <div className="space-y-2">
          <ol className="flex gap-2 text-xs" aria-label="Progress">
            {STEPS.map((s, i) => (
              <li
                key={s}
                aria-current={i === stepIndex ? "step" : undefined}
                className={`rounded-full px-2.5 py-1 font-medium ${
                  i < stepIndex ? "bg-emerald-50 text-emerald-800" : i === stepIndex ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-500"
                }`}
              >
                {i < stepIndex ? "✓ " : ""}
                {s.charAt(0) + s.slice(1).toLowerCase()}
              </li>
            ))}
          </ol>
          <h1 className="text-xl font-semibold leading-snug">{du.title}</h1>
          {du.aiDrafted && (
            <p className="w-fit rounded-full bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-900">
              Wording drafted with Gemini from the recorded entries
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            {du.donor.name} · {formatDate(du.periodStart)} to {formatDate(du.periodEnd)} · built {formatDateTime(du.generatedAt)}
            {du.approvedBy && du.approvedAt ? ` · approved by ${du.approvedBy.name}, ${formatDateTime(du.approvedAt)}` : ""}
            {du.sentAt ? ` · sent ${formatDateTime(du.sentAt)} to ${du.sentTo}` : ""}
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <article className="h-fit rounded-xl border bg-white p-4" aria-label="Preview">
            <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Preview</p>
            <DonorUpdateBody body={du.body} />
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
            />
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <section aria-labelledby="sources" className="space-y-2">
            <h2 id="sources" className="font-semibold">
              Built from {sources.length} recorded entries
            </h2>
            <ul className="divide-y rounded-xl border bg-white text-sm">
              {sources.map((s) => (
                <li key={s.id} className="px-3 py-2">
                  <p className="font-medium">
                    {s.milestone.title} <span className="font-normal text-muted-foreground">· {s.milestone.project.name}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {STATUS_LABELS[s.status]} · {formatDateTime(s.recordedAt)} · {s.recordedBy.name}
                  </p>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="audit" className="space-y-2">
            <h2 id="audit" className="font-semibold">
              Audit trail
            </h2>
            <ol className="divide-y rounded-xl border bg-white text-sm">
              {auditRows.map((a) => (
                <li key={a.id} className="px-3 py-2">
                  <p className="font-medium">{ACTION_LABELS[a.action] ?? a.action}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(a.createdAt)} · {a.actor?.name ?? "System"}
                  </p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </main>
    </>
  );
}
