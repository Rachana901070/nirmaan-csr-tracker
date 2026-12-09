// Alerts list (plan T17, A8): newest first, unread highlighted. Opening one marks it read.
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/access";
import { formatDateTime, formatRelative } from "@/lib/freshness";
import { AppShell } from "@/components/shell/app-shell";
import { syncDueAlerts } from "@/lib/alerts";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { IconActivity, IconBell, IconCalendar, IconClock, IconFileText, IconListChecks } from "@/components/ui/icons";
import type { AlertType } from "@/generated/prisma/enums";

export const metadata = { title: "Alerts" };

export const dynamic = "force-dynamic";

const TYPE_LABELS: Record<AlertType, string> = {
  PROGRESS_UPDATE_ADDED: "New update",
  MILESTONE_OVERDUE: "Overdue",
  MILESTONE_STALE: "No recent update",
  DONOR_UPDATE_DUE: "Donor update due",
  MILESTONE_CHANGED: "Milestone changed",
};

const TYPE_ICON: Record<AlertType, React.ReactNode> = {
  PROGRESS_UPDATE_ADDED: <IconActivity size={18} />,
  MILESTONE_OVERDUE: <IconCalendar size={18} />,
  MILESTONE_STALE: <IconClock size={18} />,
  DONOR_UPDATE_DUE: <IconFileText size={18} />,
  MILESTONE_CHANGED: <IconListChecks size={18} />,
};
const TYPE_CHIP: Record<AlertType, string> = {
  PROGRESS_UPDATE_ADDED: "bg-sky-50 text-sky-700",
  MILESTONE_OVERDUE: "bg-red-50 text-red-700",
  MILESTONE_STALE: "bg-orange-50 text-orange-700",
  DONOR_UPDATE_DUE: "bg-violet-50 text-violet-700",
  MILESTONE_CHANGED: "bg-teal-50 text-teal-700",
};

const TYPE_STYLES: Record<AlertType, string> = {
  PROGRESS_UPDATE_ADDED: "bg-sky-50 text-sky-800",
  MILESTONE_OVERDUE: "bg-red-600 text-white",
  MILESTONE_STALE: "bg-orange-100 text-orange-900",
  DONOR_UPDATE_DUE: "bg-violet-50 text-violet-900",
  MILESTONE_CHANGED: "bg-teal-50 text-teal-900",
};

export default async function AlertsPage() {
  const user = await requirePageUser("OPERATIONS_MANAGER", "PARTNERSHIPS");
  const now = new Date();
  await syncDueAlerts(user, now); // so alerts created by this check show in the list below
  const alerts = await db.alert.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 50 });
  const unread = alerts.filter((a) => !a.readAt).length;

  return (
    <AppShell user={user} width="narrow">
      <div className="space-y-4">
        <PageHeader
          icon={<IconBell size={22} />}
          title="Alerts"
          description={`${unread ? `${unread} unread` : "All caught up"}. Checked each time you open a page; nothing is emailed.`}
          actions={
            unread > 0 && (
              <form action="/api/alerts/read-all" method="post">
                <button type="submit" className="rounded-lg border bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50">
                  Mark all read
                </button>
              </form>
            )
          }
        />

        {alerts.length === 0 ? (
          <EmptyState title="No alerts yet">You&apos;ll see new updates, overdue milestones and due donor updates here.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-card">
            {alerts.map((a) => (
              <li key={a.id}>
                {/* Plain <a>, not <Link>: opening marks the alert read, so it must not be prefetched. */}
                <a href={`/alerts/${a.id}`} className={`flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50 ${a.readAt ? "" : "bg-amber-50/50"}`}>
                  <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${TYPE_CHIP[a.type]}`} aria-hidden="true">
                    {TYPE_ICON[a.type]}
                  </span>
                  <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${TYPE_STYLES[a.type]}`}>{TYPE_LABELS[a.type]}</span>
                    {!a.readAt && <span className="text-[11px] font-semibold text-red-700">Unread</span>}
                  </span>
                  <span className={`mt-1 block text-sm break-words ${a.readAt ? "text-slate-700" : "font-medium"}`}>{a.message}</span>
                  <span className="text-xs text-muted-foreground" title={formatDateTime(a.createdAt)}>
                    {formatRelative(a.createdAt, now)}
                  </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AppShell>
  );
}
