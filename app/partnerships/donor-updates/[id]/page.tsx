// Donor update draft view (T10). Task 11 adds edit, approve, export and mark-as-sent here.
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/access";
import { formatDate, formatDateTime } from "@/lib/freshness";
import { STATUS_LABELS } from "@/lib/validation/common";
import { AppHeader } from "@/components/app-header";
import { DonorUpdateBody } from "@/components/donor-update/donor-update-body";

export const dynamic = "force-dynamic";

export default async function DonorUpdatePage({ params }: PageProps<"/partnerships/donor-updates/[id]">) {
  const user = await requirePageUser("PARTNERSHIPS");
  const { id } = await params;
  const du = await db.donorUpdate.findUnique({
    where: { id },
    include: {
      donor: { select: { name: true } },
      createdBy: { select: { name: true } },
      sources: {
        include: {
          progressUpdate: {
            select: {
              id: true,
              status: true,
              note: true,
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
  const sources = du.sources
    .map((s) => s.progressUpdate)
    .sort((a, b) => a.milestone.project.name.localeCompare(b.milestone.project.name) || a.milestone.title.localeCompare(b.milestone.title));

  return (
    <>
      <AppHeader user={user} active="/partnerships" />
      <main className="mx-auto w-full max-w-3xl space-y-5 px-4 py-5">
        <Link href="/partnerships" className="text-sm underline underline-offset-4">
          ← Donor updates
        </Link>

        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{du.status}</p>
          <h1 className="text-xl font-semibold leading-snug">{du.title}</h1>
          <p className="text-sm text-muted-foreground">
            {du.donor.name} · {formatDate(du.periodStart)} to {formatDate(du.periodEnd)} · built from the record{" "}
            {formatDateTime(du.generatedAt)} by {du.createdBy.name}
          </p>
        </div>

        <article className="rounded-xl border bg-white p-4">
          <DonorUpdateBody body={du.body} />
        </article>

        <section aria-labelledby="sources" className="space-y-2">
          <h2 id="sources" className="font-semibold">
            Built from {sources.length} recorded entries
          </h2>
          <p className="text-xs text-muted-foreground">
            Every fact above comes from one of these Operations Manager updates, so you can trace what the donor was told.
          </p>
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

        <p className="rounded-lg bg-slate-50 p-3 text-xs text-muted-foreground">
          Next (Task 11): edit the wording, approve, export and mark as sent.
        </p>
      </main>
    </>
  );
}