// In-app alerts (plan T17, A8 "in-app alert list for changes and due dates", M1 no live push).
// Two ways alerts are created:
//   1. On change: a new progress update -> every Partnerships user (alertProgressUpdate, called on save).
//   2. On due dates: checked when a user loads any page (syncDueAlerts, called from the header).
//        Overdue milestone        -> its Operations Manager and every Partnerships user
//        Stale milestone (A7)     -> its Operations Manager (Partnerships already sees the flag)
//        Donor update due (7 days, from the link's next-update date) -> every Partnerships user
//   3. On milestone change (decision ms-5): Partnerships add, change or delete a milestone -> its project's
//        Operations Manager (alertMilestoneChanged, written in the same transaction as the change).
// Each alert has a dedupe key, unique per user, so reloading a page never repeats an alert.
// Viewers get no alerts (read-only Leadership role).
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/access";
import type { AlertType } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { getMilestoneStatuses } from "@/lib/status";
import { dbDateKey, formatDate, localDateKey } from "@/lib/freshness";
import { STATUS_LABELS } from "@/lib/validation/common";
import { config } from "@/lib/config";

type NewAlert = { userId: string; type: AlertType; entityType: string; entityId: string; message: string; href: string; dedupeKey: string };

async function save(alerts: NewAlert[]) {
  if (alerts.length) await db.alert.createMany({ data: alerts, skipDuplicates: true });
}

const partnershipsIds = async () => (await db.user.findMany({ where: { role: "PARTNERSHIPS" }, select: { id: true } })).map((u) => u.id);

/** On change: tell Partnerships about a new progress update. Never blocks the save if it fails. */
export async function alertProgressUpdate(updateId: string) {
  try {
    const u = await db.progressUpdate.findUniqueOrThrow({
      where: { id: updateId },
      select: {
        id: true,
        status: true,
        correctsId: true,
        recordedBy: { select: { name: true } },
        milestone: { select: { title: true, project: { select: { id: true, name: true } } } },
      },
    });
    const what = u.correctsId ? "corrected" : "updated";
    const message = `${u.recordedBy.name} ${what} "${u.milestone.title}" (${u.milestone.project.name}): ${STATUS_LABELS[u.status]}.`;
    await save(
      (await partnershipsIds()).map((userId) => ({
        userId,
        type: "PROGRESS_UPDATE_ADDED",
        entityType: "ProgressUpdate",
        entityId: u.id,
        message,
        href: `/status?project=${u.milestone.project.id}`,
        dedupeKey: `update:${u.id}`,
      })),
    );
  } catch (error) {
    console.error("alertProgressUpdate failed", error);
  }
}

const CHANGE_WORDS = { added: "added", changed: "changed", deleted: "deleted" } as const;

/**
 * On milestone change (decision ms-5): tell the project's Operations Manager that Partnerships added, changed or
 * deleted one of their milestones. Runs inside the change's transaction, so there is never a change without its alert.
 */
export async function alertMilestoneChanged(
  tx: Prisma.TransactionClient,
  e: { milestoneId: string; projectId: string; title: string; change: keyof typeof CHANGE_WORDS },
) {
  const project = await tx.project.findUniqueOrThrow({ where: { id: e.projectId }, select: { name: true, operationsManagerId: true } });
  await tx.alert.create({
    data: {
      userId: project.operationsManagerId,
      type: "MILESTONE_CHANGED",
      entityType: "Milestone",
      entityId: e.milestoneId,
      message: `Partnerships ${CHANGE_WORDS[e.change]} the milestone "${e.title}" (${project.name}).`,
      href: e.change === "deleted" ? "/ops" : `/ops/milestones/${e.milestoneId}`,
      // One alert per change: the time keeps repeated edits apart.
      dedupeKey: `milestone-${e.change}:${e.milestoneId}:${new Date().toISOString()}`,
    },
  });
}

/** On due dates: create any missing overdue, stale and donor-update-due alerts for this user. */
export async function syncDueAlerts(user: CurrentUser, now: Date = new Date()) {
  if (user.role === "VIEWER") return;
  const alerts: NewAlert[] = [];

  const rows = await getMilestoneStatuses(user.role === "OPERATIONS_MANAGER" ? { operationsManagerId: user.id } : {}, now);
  const milestoneHref = (milestoneId: string, projectId: string) =>
    user.role === "OPERATIONS_MANAGER" ? `/ops/milestones/${milestoneId}` : `/status?project=${projectId}`;

  for (const r of rows) {
    if (r.freshness.isOverdue) {
      alerts.push({
        userId: user.id,
        type: "MILESTONE_OVERDUE",
        entityType: "Milestone",
        entityId: r.milestone.id,
        message: `"${r.milestone.title}" (${r.project.name}) is overdue: it was planned for ${formatDate(r.milestone.plannedDueDate)}.`,
        href: milestoneHref(r.milestone.id, r.project.id),
        dedupeKey: `overdue:${r.milestone.id}:${dbDateKey(r.milestone.plannedDueDate)}`, // a new due date can alert again
      });
    }
    if (user.role === "OPERATIONS_MANAGER" && r.freshness.isStale && r.latest) {
      alerts.push({
        userId: user.id,
        type: "MILESTONE_STALE",
        entityType: "Milestone",
        entityId: r.milestone.id,
        message: `"${r.milestone.title}" (${r.project.name}) has had no update for ${r.freshness.daysSinceUpdate} days.`,
        href: milestoneHref(r.milestone.id, r.project.id),
        dedupeKey: `stale:${r.milestone.id}:${r.latest.id}`, // a new update resets it
      });
    }
  }

  if (user.role === "PARTNERSHIPS") {
    const todayKey = localDateKey(now);
    const windowEnd = new Date(Date.parse(`${todayKey}T00:00:00Z`) + config.dueSoonDays * 86_400_000);
    const links = await db.projectDonor.findMany({
      where: { nextUpdateDue: { not: null, lte: windowEnd }, project: { state: "ACTIVE" } },
      select: { donorId: true, nextUpdateDue: true, reportingFrequency: true, donor: { select: { name: true } } },
      orderBy: { nextUpdateDue: "asc" },
    });
    const seen = new Set<string>();
    for (const l of links) {
      if (seen.has(l.donorId)) continue; // earliest date per donor
      seen.add(l.donorId);
      const due = l.nextUpdateDue!;
      // Already handled: an update was sent for this donor within one reporting cycle before the due date.
      const cycleDays = l.reportingFrequency === "MONTHLY" ? 30 : 91;
      const sent = await db.donorUpdate.count({
        where: { donorId: l.donorId, status: "SENT", sentAt: { gte: new Date(due.getTime() - cycleDays * 86_400_000) } },
      });
      if (sent > 0) continue;
      const overdue = dbDateKey(due) < todayKey;
      alerts.push({
        userId: user.id,
        type: "DONOR_UPDATE_DUE",
        entityType: "Donor",
        entityId: l.donorId,
        message: `Donor update for ${l.donor.name} is ${overdue ? "overdue" : "due"}: ${formatDate(due)}.`,
        href: "/partnerships",
        dedupeKey: `donor-due:${l.donorId}:${dbDateKey(due)}`,
      });
    }
  }

  await save(alerts);
}

export async function unreadAlertCount(userId: string) {
  return db.alert.count({ where: { userId, readAt: null } });
}
