import { DoneNotice } from "@/components/removal/notice";
// Donor updates home for Partnerships (T10): start a new draft, and see every donor update so far.
import Link from "next/link";
import { db } from "@/lib/db";
import { canSeeDonorContact, requirePageUser } from "@/lib/access";
import { dbDateKey, formatDate, formatDateTime, localDateKey } from "@/lib/freshness";
import { AppHeader } from "@/components/app-header";
import { NewDonorUpdateForm } from "@/components/donor-update/new-donor-update-form";
import type { DonorUpdateStatus } from "@/generated/prisma/enums";

export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<DonorUpdateStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-800",
  REVIEWED: "bg-amber-50 text-amber-900",
  APPROVED: "bg-emerald-50 text-emerald-800",
  SENT: "bg-sky-50 text-sky-800",
};

export default async function PartnershipsHome({ searchParams }: PageProps<"/partnerships">) {
  const user = await requirePageUser("PARTNERSHIPS");
  const { done } = await searchParams;
  const [donors, updates] = await Promise.all([
    db.donor.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        contactPerson: true,
        contactEmail: true,
        projects: { where: { project: { state: "ACTIVE" } }, select: { id: true } },
        donorUpdates: { where: { status: "SENT" }, orderBy: { periodEnd: "desc" }, take: 1, select: { periodEnd: true } },
      },
    }),
    db.donorUpdate.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        status: true,
        periodStart: true,
        periodEnd: true,
        generatedAt: true,
        aiDrafted: true,
        donor: { select: { name: true } },
        createdBy: { select: { name: true } },
      },
    }),
  ]);

  const now = new Date();
  const threeMonthsAgo = new Date(now.getTime() - 91 * 24 * 60 * 60 * 1000);
  const donorOptions = donors.map((d) => {
    const lastEnd = d.donorUpdates[0]?.periodEnd;
    const suggestedStart = lastEnd
      ? dbDateKey(new Date(lastEnd.getTime() + 24 * 60 * 60 * 1000))
      : localDateKey(threeMonthsAgo);
    return { id: d.id, name: d.name, projectCount: d.projects.length, suggestedStart };
  });
  const showContact = canSeeDonorContact(user);

  return (
    <>
      <AppHeader user={user} active="/partnerships" />
      <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-5">
        <h1 className="text-xl font-semibold">Donor updates</h1>
        <DoneNotice done={done} />

        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <NewDonorUpdateForm donors={donorOptions} today={localDateKey(now)} />

          <section aria-labelledby="all-updates" className="space-y-2">
            <h2 id="all-updates" className="font-semibold">
              All donor updates ({updates.length})
            </h2>
            {updates.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
            <ul className="space-y-2">
              {updates.map((u) => (
                <li key={u.id}>
                  <Link
                    href={`/partnerships/donor-updates/${u.id}`}
                    className="block rounded-xl border bg-white p-3 hover:bg-slate-50"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 text-sm font-medium break-words">{u.donor.name}</p>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[u.status]}`}>
                        {u.status.charAt(0) + u.status.slice(1).toLowerCase()}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(u.periodStart)} to {formatDate(u.periodEnd)} · built {formatDateTime(u.generatedAt)} by{" "}
                      {u.createdBy.name}
                      {u.aiDrafted ? " · AI-assisted" : ""}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section aria-labelledby="donors" className="space-y-2">
          <h2 id="donors" className="font-semibold">
            Donors
          </h2>
          <ul className="grid gap-2 sm:grid-cols-3">
            {donors.map((d) => (
              <li key={d.id} className="rounded-xl border bg-white p-3 text-sm">
                <p className="font-medium">{d.name}</p>
                <p className="text-xs text-muted-foreground">
                  {d.projects.length} active project{d.projects.length === 1 ? "" : "s"}
                  {showContact ? ` · ${d.contactPerson}, ${d.contactEmail}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </>
  );
}