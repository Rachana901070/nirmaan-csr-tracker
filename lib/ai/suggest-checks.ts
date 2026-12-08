// AI2 deterministic checks (Step 5: "the API's normal validation runs on the result"). No model involved.
//   Fail (nothing is filled in): a number in the suggested note or activities that isn't in the quick note,
//     a link or email, empty or over-long text.
//   Adjust (filled in without it): an expected date when the quick note states no time at all, or an invalid date.
import { dateSchema } from "@/lib/validation/common";
import { numbersIn } from "./checks";
import type { SuggestOutput } from "./suggest-prompt";

const TIME_WORDS =
  /\d|\b(today|tomorrow|tonight|week|weeks|month|months|day|days|monday|tuesday|wednesday|thursday|friday|saturday|sunday|jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)\b/i;

export type CheckedSuggestion = { suggestion: SuggestOutput; problems: string[]; adjustments: string[]; passed: boolean };

export function checkSuggestion(raw: SuggestOutput, quickNote: string, todayKey: string): CheckedSuggestion {
  const problems: string[] = [];
  const adjustments: string[] = [];
  const s: SuggestOutput = {
    status: raw.status,
    note: raw.note.trim(),
    activitiesDone: raw.activitiesDone?.trim() || null,
    expectedCompletionDate: raw.expectedCompletionDate?.trim() || null,
  };

  if (!s.note) problems.push("The suggested note is empty.");
  if (s.note.length > 1000) problems.push("The suggested note is too long.");
  if ((s.activitiesDone?.length ?? 0) > 1000) problems.push("The suggested activities are too long.");

  const allowed = new Set(numbersIn(quickNote));
  const added = numbersIn(`${s.note} ${s.activitiesDone ?? ""}`).filter((n) => !allowed.has(n));
  if (added.length) problems.push(`Adds numbers that aren't in your note: ${[...new Set(added)].join(", ")}.`);
  if (/https?:\/\/|www\.|\S+@\S+\.\S+/i.test(`${s.note} ${s.activitiesDone ?? ""}`)) problems.push("Contains a link or email address.");

  if (s.expectedCompletionDate) {
    if (!dateSchema.safeParse(s.expectedCompletionDate).success) {
      adjustments.push("Left out an expected date that wasn't a valid date.");
      s.expectedCompletionDate = null;
    } else if (!TIME_WORDS.test(quickNote)) {
      adjustments.push("Left out an expected date because your note doesn't mention a time.");
      s.expectedCompletionDate = null;
    } else if (s.expectedCompletionDate < todayKey) {
      adjustments.push("Left out an expected date that is in the past.");
      s.expectedCompletionDate = null;
    }
  }

  return { suggestion: s, problems, adjustments, passed: problems.length === 0 };
}
