// Alerts list (plan T17, A8): newest first, unread highlighted. Opening one marks it read.
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/access";
import { formatDateTime, formatRelative } from "@/lib/freshness";
import { AppHeader } from "@/components/app-header";
import { syncDueAlerts } from "@/lib/alerts";
import { ROLE_HOME } from "@/lib/roles";
import Link from "next/link";
import type { AlertType } from "@/generated/prisma/enums";

export const dynamic = "force-dynamic";

const TYPE_LABELS: Record<AlertType, string> = {
  PROGRESS_UPDATE_ADDED: "New update",
  MILESTONE_OVERDUE: "Overdue",
  MILESTONE_STALE: "No recent update",
  DONOR_UPDATE_DUE: "Donor update due",
};
// Back link to each role's home, in the same style as the other "← …" links.
const BACK_LABEL = { OPERATIONS_MANAGER: "My milestones", PARTNERSHIPS: "Project status" } as const;

const TYPE_STYLES: Record<AlertType, string> = {
  PROGRESS_UPDATE_ADDED: "bg-sky-50 text-sky-800",
  MILESTONE_OVERDUE: "bg-red-600 text-white",
  MILESTONE_STALE: "bg-orange-100 text-orange-900",
  DONOR_UPDATE_DUE: "bg-violet-50 text-violet-900",
};

export default async function AlertsPage() {
  const user = await requirePageUser("OPERATIONS_MANAGER", "PARTNERSHIPS");
  const now = new Date();
  await syncDueAlerts(user, now); // so alerts created by this check show in the list below
  const alerts = await db.alert.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 50 });
  const unread = alerts.filter((a) => !a.readAt).length;

  return (
    <>
      <AppHeader user={user} active="/alerts" />
      <main className="mx-auto w-full max-w-2xl space-y-4 px-4 py-5">
        <Link href={ROLE_HOME[user.role]} className="inline-block py-1 text-sm underline underline-offset-4">
          ← {BACK_LABEL[user.role as keyof typeof BACK_LABEL]}
        </Link>
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Alerts</h1>
            <p className="text-sm text-muted-foreground">
              {unread ? `${unread} unread` : "All caught up"}. Checked each time you open a page; nothing is emailed.
            </p>
          </div>
          {unread > 0 && (
            <form action="/api/alerts/read-all" method="post">
              <button type="submit" className="shrink-0 text-sm underline underline-offset-4">
                Mark all read
              </button>
            </form>
          )}
        </div>

        {alerts.length === 0 ? (
          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">No alerts yet.</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-white">
            {alerts.map((a) => (
              <li key={a.id}>
                {/* Plain <a>, not <Link>: opening marks the alert read, so it must not be prefetched. */}
                <a href={`/alerts/${a.id}`} className={`block px-4 py-3 ${a.readAt ? "" : "bg-amber-50/60"}`}>
                  <span className="flex items-center gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${TYPE_STYLES[a.type]}`}>{TYPE_LABELS[a.type]}</span>
                    {!a.readAt && <span className="text-[11px] font-semibold text-red-700">Unread</span>}
                  </span>
                  <span className={`mt-1 block text-sm break-words ${a.readAt ? "text-slate-700" : "font-medium"}`}>{a.message}</span>
                  <span className="text-xs text-muted-foreground" title={formatDateTime(a.createdAt)}>
                    {formatRelative(a.createdAt, now)}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
