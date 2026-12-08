// Freshness rules and date formatting (Step 4 "Freshness rules", E7, E8).
// Pure functions with no database code: safe in server and client components, and easy to test.
import type { MilestoneStatus } from "@/generated/prisma/enums";
import { config } from "@/lib/config";

const DAY_MS = 24 * 60 * 60 * 1000;

export type FreshnessInput = {
  plannedDueDate: Date; // @db.Date, stored as UTC midnight
  latest: { status: MilestoneStatus; recordedAt: Date } | null;
};

export type Freshness = {
  /** Time of the latest progress update, or null for "No update yet". */
  lastUpdatedAt: Date | null;
  daysSinceUpdate: number | null;
  /** Not completed, and the latest update is older than the stale threshold (A7). */
  isStale: boolean;
  /** Planned due date has passed (India date) and the latest status is not Completed. */
  isOverdue: boolean;
  /** Not completed and due within the next few days (Ops home ordering). */
  isDueSoon: boolean;
  /** Whole days until the due date; negative when overdue. */
  dueInDays: number;
};

/** "YYYY-MM-DD" for a moment, as a calendar date in the app's time zone. */
export function localDateKey(moment: Date, timeZone: string = config.timeZone): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(moment);
}

/** "YYYY-MM-DD" for a @db.Date value (already a calendar date at UTC midnight). */
export function dbDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function daysBetweenKeys(fromKey: string, toKey: string): number {
  return Math.round((Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / DAY_MS);
}

export function getFreshness(
  input: FreshnessInput,
  now: Date = new Date(),
  settings: { staleDays: number; dueSoonDays: number; timeZone: string } = config,
): Freshness {
  const completed = input.latest?.status === "COMPLETED";
  const todayKey = localDateKey(now, settings.timeZone);
  const dueInDays = daysBetweenKeys(todayKey, dbDateKey(input.plannedDueDate));

  const lastUpdatedAt = input.latest?.recordedAt ?? null;
  const daysSinceUpdate = lastUpdatedAt ? Math.floor((now.getTime() - lastUpdatedAt.getTime()) / DAY_MS) : null;

  return {
    lastUpdatedAt,
    daysSinceUpdate,
    isStale: !completed && daysSinceUpdate !== null && daysSinceUpdate > settings.staleDays,
    isOverdue: !completed && dueInDays < 0,
    isDueSoon: !completed && dueInDays >= 0 && dueInDays <= settings.dueSoonDays,
    dueInDays,
  };
}

// ---------- formatting (always in the app's time zone, E8) ----------

/** "8 Dec 2026, 10:36 am" in India time. */
export function formatDateTime(moment: Date, timeZone: string = config.timeZone): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(moment);
}

/** "15 Dec 2026" for a @db.Date value. Uses UTC on purpose: the value is a calendar date, not a moment. */
export function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(date);
}

/** "just now", "3 hours ago", "2 days ago". */
export function formatRelative(moment: Date, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - moment.getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

/** "Due today", "Due in 3 days", "5 days overdue". */
export function formatDue(f: Pick<Freshness, "dueInDays" | "isOverdue">): string {
  if (f.isOverdue) return `${-f.dueInDays} day${f.dueInDays === -1 ? "" : "s"} overdue`;
  if (f.dueInDays === 0) return "Due today";
  if (f.dueInDays > 0) return `Due in ${f.dueInDays} day${f.dueInDays === 1 ? "" : "s"}`;
  return `Was due ${-f.dueInDays} days ago`; // completed milestones with a past date
}