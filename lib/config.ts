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
  /** AI1/AI2 settings (A12, A15). The model is a setting, not code. */
  /** Voice notes (E2, E3). Speech-to-text is Groq Whisper only (decision V2), with the same GROQ_API_KEY. */
  voice: {
    /** Off with VOICE_ENABLED=false, and always off when AI_ENABLED=false. */
    enabled: process.env.AI_ENABLED !== "false" && process.env.VOICE_ENABLED !== "false",
    /** whisper-large-v3 is the only Groq model that translates speech straight into English. */
    model: process.env.VOICE_MODEL || "whisper-large-v3",
    maxSeconds: numberFromEnv("VOICE_MAX_SECONDS", 60),
    timeoutMs: numberFromEnv("VOICE_TIMEOUT_MS", 15_000),
    /** Decision V6: per Operations Manager. */
    limitPer5Min: numberFromEnv("VOICE_LIMIT_PER_5_MIN", 6),
    limitPerDay: numberFromEnv("VOICE_LIMIT_PER_DAY", 60),
    /** About 60 s of compressed speech is well under 1 MB; 3 MB leaves room for iPhone's mp4/aac. */
    maxBytes: 2 * 1024 * 1024, // 60 s of opus is about 0.5 MB; iPhone mp4/aac about 1 MB
  },
  ai: {
    /** Master switch. Off -> the template draft is used and no call is made (TC18). On unless AI_ENABLED=false. */
    enabled: process.env.AI_ENABLED !== "false",
    model: process.env.AI_MODEL || "openai/gpt-oss-120b",
    /** Step 5: give up after 20 s and keep the template draft (TC19). */
    timeoutMs: numberFromEnv("AI_TIMEOUT_MS", 20_000),
    /** How hard the model thinks. "low" keeps a narrative well inside the 20 s limit. */
    effort: (process.env.AI_EFFORT || "low") as "low" | "medium" | "high",
  },
} as const;
