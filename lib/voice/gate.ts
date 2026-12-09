// Voice notes and quick notes (E2, E3, V11): the deterministic quality gate. No LLM, no I/O.
// Runs on the server after speech-to-text and again before every AI suggestion, so a crafted request can't skip it.
// A rejected note never reaches the update-generation model.
import { normalise, stem, tokens } from "./normalise";

/** One Whisper verbose_json segment (only the fields the gate reads). */
export type Segment = { text?: string; no_speech_prob?: number; avg_logprob?: number; compression_ratio?: number };

export type GateReason = "silence" | "unclear" | "too_short" | "no_progress";
export type GateResult = { ok: true; text: string } | { ok: false; reason: GateReason; message: string };

export const GATE_MESSAGES: Record<GateReason, string> = {
  silence: "We didn't hear anything. Try again closer to the phone.",
  unclear: "That didn't come through clearly. Please try again, or type your note.",
  too_short: "That was too short. Say what has happened on the milestone, for example what was finished, started or delayed.",
  no_progress: "We couldn't hear any progress in that. Say what has happened, for example what was finished, started or delayed, and any numbers.",
};

export const THRESHOLDS = {
  noSpeechProb: 0.6, // a segment above this is probably silence or noise
  minAvgLogprob: -1.0, // mean below this is too unsure to trust
  maxCompressionRatio: 2.4, // above this Whisper is usually looping on itself
  minWords: 3,
  minUniqueRatio: 0.3, // unique / total words, for notes of 6 words or more
};

/**
 * Text Whisper is known to produce from silence or background noise (it was trained on subtitled video).
 * Removed wherever they appear; what is left must still pass the gate.
 */
const PHANTOM_PATTERNS: RegExp[] = [
  /thanks? (you )?(so much )?for watching[.!]?/gi,
  /(please )?(like (and|&) )?subscribe( to (my|our|the) channel)?[.!]?/gi,
  /subtitles? (by|from) [^.]*[.!]?/gi,
  /transcribed by [^.]*[.!]?/gi,
  /amara\.org[^.]*[.!]?/gi,
  /see you (in the )?next (video|time)[.!]?/gi,
];
/** Whole-note phantoms: harmless inside a real note, but alone they mean nothing was said. */
const PHANTOM_WHOLE = new Set(["you", "thank you", "thanks", "bye", "bye bye", "okay", "ok", "hmm", "music", "applause", "silence", "the end"]);

/** Stems that say something happened (or didn't), matched against the start of each word: "complet" covers completed. */
const PROGRESS_STEMS = [
  "done", "complet", "finish", "start", "began", "begun", "begin", "underway", "ongoing", "progress", "delay",
  "pending", "waiting", "await", "stuck", "halt", "stopped", "built", "build", "construct", "install", "train",
  "conduct", "organi", "distribut", "deliver", "arriv", "receiv", "procur", "purchas", "bought", "ordered",
  "signed", "approv", "submit", "plant", "repair", "paint", "launch", "enrol", "attend", "cancel", "postpon",
  "remain", "partial", "nearly", "almost", "inaugurat", "visited", "survey", "hired", "recruit", "shortage",
  "problem", "flood", "fail", "success", "achiev", "reached", "covered", "benefit", "happen", "expect", "schedul",
  "resum", "restart", "behind", "ahead", "pend", "verif", "inspect", "dispatch", "sanction", "releas", "collect",
];
/** Short words that only count when they match exactly ("set" yes, "settlement" no). */
const PROGRESS_WORDS = new Set([
  "set", "going", "held", "hold", "late", "half", "fix", "fixed", "lay", "laid", "dug", "dig", "ready", "tested",
  "handed", "opened", "closed", "moved", "planned", "track", "rain", "rains", "issue", "issues", "slow", "working", "%",
]);

export function words(text: string): string[] {
  return normalise(text).split(" ").filter((w) => /[\p{L}\p{N}%]/u.test(w));
}

/** True when the text says something happened: a number, or a word from the progress list (minus any excluded words). */
export function hasProgressSignal(text: string, exclude: Set<string> = new Set()): boolean {
  for (const w of words(text)) {
    if (exclude.has(w) || exclude.has(stem(w))) continue;
    if (/\d/.test(w) || PROGRESS_WORDS.has(w)) return true;
    if (PROGRESS_STEMS.some((s) => w.startsWith(s))) return true;
  }
  return false;
}

/** Strip known phantom phrases; returns the cleaned text. */
export function stripPhantoms(text: string): string {
  let t = text;
  for (const p of PHANTOM_PATTERNS) t = t.replace(p, " ");
  return t.replace(/\s+/g, " ").trim();
}

/**
 * The gate. `segments` come from Whisper's verbose_json; typed quick notes have none and are checked on the text only.
 * Order matters: silence first, then confidence, then content.
 */
export function checkNote(rawText: string, segments: Segment[] = []): GateResult {
  const fail = (reason: GateReason): GateResult => ({ ok: false, reason, message: GATE_MESSAGES[reason] });
  const raw = rawText.trim();

  if (segments.length > 0) {
    const quiet = segments.filter((s) => (s.no_speech_prob ?? 0) > THRESHOLDS.noSpeechProb).length;
    if (quiet * 2 > segments.length) return fail("silence");
    const probs = segments.map((s) => s.avg_logprob).filter((v): v is number => typeof v === "number");
    if (probs.length && probs.reduce((a, b) => a + b, 0) / probs.length < THRESHOLDS.minAvgLogprob) return fail("unclear");
    if (segments.some((s) => (s.compression_ratio ?? 0) > THRESHOLDS.maxCompressionRatio)) return fail("unclear");
  }

  const text = stripPhantoms(raw);
  const plain = normalise(text);
  if (!plain || PHANTOM_WHOLE.has(plain)) return fail(raw && segments.length === 0 ? "too_short" : "silence");

  const all = words(text);
  // Counted without filler ("hello", "okay", "the"…), so "hello hello testing" is too short.
  if (tokens(text).length < THRESHOLDS.minWords) return fail("too_short");
  if (all.length >= 6 && new Set(all).size / all.length < THRESHOLDS.minUniqueRatio) return fail("unclear");
  // Gibberish: most "words" have no vowel at all (keyboard mashing, or noise transcribed as letters).
  const letterWords = all.filter((w) => /^\p{L}+$/u.test(w) && /^[a-z]+$/.test(w));
  if (letterWords.length >= 3 && letterWords.filter((w) => !/[aeiouy]/.test(w)).length * 2 > letterWords.length) return fail("unclear");
  if (!hasProgressSignal(text)) return fail("no_progress");
  return { ok: true, text };
}
