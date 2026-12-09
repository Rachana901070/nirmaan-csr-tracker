"use client";

// Quick voice update (E3): carries the confirmed note from My milestones to the update page in this tab's
// session storage, keyed by milestone. Never in the URL (URLs end up in history and logs). Used once, then removed.
const KEY = (milestoneId: string) => `voice-note:${milestoneId}`;
const MAX_AGE_MS = 10 * 60_000;

export function carryNote(milestoneId: string, text: string): void {
  try {
    sessionStorage.setItem(KEY(milestoneId), JSON.stringify({ text, at: Date.now() }));
  } catch {
    // storage blocked (private mode): the person lands on the form and can paste or retype
  }
}

export function takeCarriedNote(milestoneId: string): string | null {
  try {
    const raw = sessionStorage.getItem(KEY(milestoneId));
    if (!raw) return null;
    sessionStorage.removeItem(KEY(milestoneId));
    const v = JSON.parse(raw) as { text?: unknown; at?: unknown };
    if (typeof v.text !== "string" || typeof v.at !== "number" || Date.now() - v.at > MAX_AGE_MS) return null;
    return v.text.slice(0, 1000);
  } catch {
    return null;
  }
}
