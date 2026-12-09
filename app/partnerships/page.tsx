// Donor updates home for Partnerships (T10): start a new draft, and see every donor update so far.
import Link from "next/link";
import { db } from "@/lib/db";
import { canSeeDonorContact, requirePageUser } from "@/lib/access";
import { dbDateKey, formatDate, formatDateTime, localDateKey } from "@/lib/freshness";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { SummaryTile, type TileTone } from "@/components/ui/summary-tile";
import { Avatar } from "@/components/ui/avatar";
import { IconCheckCircle, IconEye, IconFileText, IconPencil, IconSend, IconUsers } from "@/components/ui/icons";
import { NewDonorUpdateForm } from "@/components/donor-update/new-donor-update-form";
import { DoneNotice } from "@/components/removal/notice";
import type { DonorUpdateStatus } from "@/generated/prisma/enums";

export const metadata = { title: "Donor updates" };

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<DonorUpdateStatus, string> = { DRAFT: "Draft", REVIEWED: "Reviewed", APPROVED: "Approved", SENT: "Sent" };
const STATUS_TONE: Record<DonorUpdateStatus, TileTone> = { DRAFT: "slate", REVIEWED: "amber", APPROVED: "green", SENT: "sky" };
const STATUS_ICON: Record<DonorUpdateStatus, React.ReactNode> = {
  DRAFT: <IconPencil size={18} />,
  REVIEWED: <IconEye size={18} />,
  APPROVED: <IconCheckCircle size={18} />,
  SENT: <IconSend size={18} />,
};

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
    <AppShell user={user} width="wide">
      <div className="space-y-6">
        <PageHeader
          icon={<IconFileText size={22} />}
          title="Donor updates"
          description="Build an update from recorded progress, review it, approve it, then send it from your own email."
        />
        <DoneNotice done={done} />

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {(["DRAFT", "REVIEWED", "APPROVED", "SENT"] as const).map((st) => (
            <SummaryTile key={st} icon={STATUS_ICON[st]} tone={STATUS_TONE[st]} label={STATUS_LABEL[st]} value={updates.filter((u) => u.status === st).length} />
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <NewDonorUpdateForm donors={donorOptions} today={localDateKey(now)} />

          <section aria-labelledby="all-updates" className="space-y-2">
            <h2 id="all-updates" className="flex items-center gap-2 font-semibold">
              All donor updates ({updates.length})
            </h2>
            {updates.length === 0 && <EmptyState title="No donor updates yet">{donors.length === 0 ? "Once a donor is linked to a project, pick it and a period to build the first update." : "Pick a donor and a period to build the first one."}</EmptyState>}
            <ul className="space-y-2">
              {updates.map((u) => (
                <li key={u.id}>
                  <Link
                    href={`/partnerships/donor-updates/${u.id}`}
                    className="flex items-start gap-3 rounded-2xl border border-slate-200/70 bg-white p-3.5 shadow-card transition duration-150 hover:-translate-y-0.5 hover:shadow-card-hover"
                  >
                    <Avatar name={u.donor.name} size="md" />
                    <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 text-sm font-semibold break-words text-slate-900">{u.donor.name}</p>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[u.status]}`}>
                        {u.status.charAt(0) + u.status.slice(1).toLowerCase()}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(u.periodStart)} to {formatDate(u.periodEnd)} · built {formatDateTime(u.generatedAt)} by{" "}
                      {u.createdBy.name}
                      {u.aiDrafted ? " · AI-assisted" : ""}
                    </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section aria-labelledby="donors" className="space-y-2">
          <h2 id="donors" className="flex items-center gap-2 font-semibold">
            <IconUsers size={18} className="text-brand" />
            Donors
          </h2>
          {donors.length === 0 && (
            <EmptyState
              title="No donors yet"
              icon={<IconUsers size={24} />}
              action={<Link href="/partnerships/projects" className="text-sm font-medium text-brand-strong underline underline-offset-4">Go to Projects</Link>}
            >
              Add donors on the Projects page, then link each one to the projects it funds.
            </EmptyState>
          )}
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {donors.map((d) => (
              <li key={d.id} className="flex items-start gap-3 rounded-2xl border border-slate-200/70 bg-white p-3.5 text-sm shadow-card">
                <Avatar name={d.name} size="md" />
                <div className="min-w-0">
                <p className="font-semibold text-slate-900">{d.name}</p>
                <p className="text-xs text-muted-foreground">
                  {d.projects.length} active project{d.projects.length === 1 ? "" : "s"}
                  {showContact ? ` · ${d.contactPerson}, ${d.contactEmail}` : ""}
                </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}
