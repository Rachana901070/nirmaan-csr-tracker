// Demo settings in one place (Step 8 "Configurable demo assumptions").
// Each can be overridden with an environment variable, so a value Nirmaan confirms later
// is a Vercel setting change, not a code change.

function numberFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const config = {
  /** A7: a milestone with no update for more than this many days is stale. 14 is a placeholder. */
  staleDays: numberFromEnv("STALE_DAYS", 14),
  /** "Due soon" window on the Ops home. */
  dueSoonDays: numberFromEnv("DUE_SOON_DAYS", 7),
  /** E8: times are stored in UTC and shown in this time zone. */
  timeZone: process.env.APP_TIME_ZONE || "Asia/Kolkata",
} as const;