// Leadership dashboard calculations (Task 19d, E4). Every figure is calculated from recorded entries
// by a rule written next to it (FORMULAS), so the page can show "Calculated" and the formula.
// Trends compare today with the same calculation as it stood 30 days ago ("as of" a date: only
// milestones that existed then, and only updates recorded by then; corrections count from when they were saved).
//
// Project health is PROVISIONAL (decision 19d-1, to be confirmed by Nirmaan): "worst milestone wins".
//   Off track        any milestone is Delayed, or overdue (past its planned date and not Completed)
//   Needs attention  otherwise, any milestone is At risk, or has had no update in 14+ days (stale, A7)
//   On track         otherwise
// To change the rule, edit projectHealth() only.
import { db } from "@/lib/db";
import type { MilestoneStatus } from "@/generated/prisma/enums";
import { config } from "@/lib/config";
import { getFreshness } from "@/lib/freshness";
import { progressPercent } from "@/lib/progress";

const DAY = 24 * 60 * 60 * 1000;
export const TREND_DAYS = 30;
export const ACTIVITY_WEEKS = 8;

export const FORMULAS = {
  progress: "Milestones whose latest update is Completed ÷ all milestones of active projects",
  onTrack: "Active projects with no delayed, overdue, at-risk or stale milestone ÷ active projects with milestones",
  offTrack: "Active projects with at least one delayed or overdue milestone",
  fresh: `Open milestones updated in the last ${config.staleDays} days ÷ all open (not completed) milestones`,
  overdue: "Milestones past their planned date whose latest update is not Completed",
  updates: `Progress updates recorded in the last ${TREND_DAYS} days`,
  health: "Provisional rule, to be confirmed by Nirmaan: worst milestone wins (see the key)",
} as const;

export type Health = "OFF_TRACK" | "ATTENTION" | "ON_TRACK" | "NO_MILESTONES";
export const HEALTH_LABELS: Record<Health, string> = {
  OFF_TRACK: "Off track",
  ATTENTION: "Needs attention",
  ON_TRACK: "On track",
  NO_MILESTONES: "No milestones yet",
};

type Update = { status: MilestoneStatus; recordedAt: Date };
type MilestoneData = { id: string; title: string; plannedDueDate: Date; createdAt: Date; updates: Update[] /* newest first */ };
export type ProjectData = { id: string; name: string; programme: string; location: string; operationsManagerName: string; milestones: MilestoneData[] };

export type MilestoneState = { id: string; title: string; status: MilestoneStatus | null; overdue: boolean; stale: boolean };
export type ProjectHealth = {
  id: string;
  name: string;
  programme: string;
  location: string;
  operationsManagerName: string;
  health: Health;
  /** Plain-words reasons, e.g. "Cooperative registered: delayed". Empty when on track. */
  reasons: string[];
  completed: number;
  total: number;
  atRisk: number;
};

export type Snapshot = {
  at: Date;
  completed: number;
  total: number;
  progress: number | null; // %
  projects: ProjectHealth[];
  healthCounts: Record<Health, number>;
  onTrackShare: number | null; // %
  open: number;
  fresh: number;
  freshShare: number | null; // %
  overdue: number;
  updatesInWindow: number;
};

/** Each milestone as it stood at `at`, or null if it didn't exist yet. */
export function milestoneAt(m: MilestoneData, at: Date): MilestoneState | null {
  const latest = m.updates.find((u) => u.recordedAt <= at) ?? null;
  if (m.createdAt > at && !latest) return null; // didn't exist yet (an update before createdAt means it was imported later)
  const f = getFreshness({ plannedDueDate: m.plannedDueDate, latest }, at);
  return { id: m.id, title: m.title, status: latest?.status ?? null, overdue: f.isOverdue, stale: f.isStale };
}

/** Provisional rule 19d-1: worst milestone wins. */
export function projectHealth(states: MilestoneState[]): { health: Health; reasons: string[] } {
  if (states.length === 0) return { health: "NO_MILESTONES", reasons: [] };
  const off = states.flatMap((s) =>
    s.status === "DELAYED" ? [`${s.title}: delayed`] : s.overdue ? [`${s.title}: overdue`] : [],
  );
  if (off.length) return { health: "OFF_TRACK", reasons: off };
  const attention = states.flatMap((s) =>
    s.status === "AT_RISK" ? [`${s.title}: at risk`] : s.stale ? [`${s.title}: no update in ${config.staleDays}+ days`] : [],
  );
  if (attention.length) return { health: "ATTENTION", reasons: attention };
  return { health: "ON_TRACK", reasons: [] };
}

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);

export function snapshot(projects: ProjectData[], at: Date): Snapshot {
  const healthCounts: Record<Health, number> = { OFF_TRACK: 0, ATTENTION: 0, ON_TRACK: 0, NO_MILESTONES: 0 };
  let completed = 0, total = 0, open = 0, fresh = 0, overdue = 0, updatesInWindow = 0;
  const since = new Date(at.getTime() - TREND_DAYS * DAY);
  const rows: ProjectHealth[] = projects.map((p) => {
    const states = p.milestones.map((m) => milestoneAt(m, at)).filter((s): s is MilestoneState => s !== null);
    for (const m of p.milestones) updatesInWindow += m.updates.filter((u) => u.recordedAt > since && u.recordedAt <= at).length;
    const done = states.filter((s) => s.status === "COMPLETED").length;
    completed += done;
    total += states.length;
    for (const s of states) {
      if (s.status === "COMPLETED") continue;
      open++;
      if (s.status !== null && !s.stale) fresh++;
      if (s.overdue) overdue++;
    }
    const { health, reasons } = projectHealth(states);
    healthCounts[health]++;
    return {
      id: p.id, name: p.name, programme: p.programme, location: p.location, operationsManagerName: p.operationsManagerName,
      health, reasons, completed: done, total: states.length,
      atRisk: states.filter((s) => s.status === "AT_RISK" || s.status === "DELAYED").length,
    };
  });
  const withMilestones = rows.length - healthCounts.NO_MILESTONES;
  return {
    at, completed, total, progress: progressPercent(completed, total), projects: rows, healthCounts,
    onTrackShare: pct(healthCounts.ON_TRACK, withMilestones), open, fresh, freshShare: pct(fresh, open), overdue, updatesInWindow,
  };
}

/** Progress updates per week, oldest first, for the last ACTIVITY_WEEKS weeks ending at `at`. */
export function weeklyUpdates(projects: ProjectData[], at: Date): { start: Date; end: Date; count: number }[] {
  const all = projects.flatMap((p) => p.milestones.flatMap((m) => m.updates.map((u) => u.recordedAt)));
  return Array.from({ length: ACTIVITY_WEEKS }, (_, i) => {
    const end = new Date(at.getTime() - (ACTIVITY_WEEKS - 1 - i) * 7 * DAY);
    const start = new Date(end.getTime() - 7 * DAY);
    return { start, end, count: all.filter((t) => t > start && t <= end).length };
  });
}

export async function loadDashboardData(): Promise<ProjectData[]> {
  // Active projects only; every update (they're small, append-only rows) so any past date can be replayed.
  const projects = await db.project.findMany({
    where: { state: "ACTIVE" },
    orderBy: { name: "asc" },
    select: {
      id: true, name: true, programme: true, location: true,
      operationsManager: { select: { name: true } },
      milestones: {
        orderBy: { sortOrder: "asc" },
        select: {
          id: true, title: true, plannedDueDate: true, createdAt: true,
          progressUpdates: { orderBy: { recordedAt: "desc" }, select: { status: true, recordedAt: true } },
        },
      },
    },
  });
  return projects.map((p) => ({
    id: p.id, name: p.name, programme: p.programme, location: p.location, operationsManagerName: p.operationsManager.name,
    milestones: p.milestones.map((m) => ({ id: m.id, title: m.title, plannedDueDate: m.plannedDueDate, createdAt: m.createdAt, updates: m.progressUpdates })),
  }));
}

export async function getDashboard(now: Date = new Date()) {
  const data = await loadDashboardData();
  const current = snapshot(data, now);
  const previous = snapshot(data, new Date(now.getTime() - TREND_DAYS * DAY));
  return { current, previous, weeks: weeklyUpdates(data, now) };
}
