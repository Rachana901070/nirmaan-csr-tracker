// AI1 deterministic checks (Step 5, TC20, TC21). No model is involved: plain rules over the text.
//   1. Every sentence cites at least one fact, and every cited fact exists.
//   2. Every number in a sentence (so every day and year of a date too) appears in its cited facts.
//   3. No links, email addresses or markup.
// Any failing sentence makes the whole draft unusable: the template draft is kept and the failures are shown.
import type { Fact } from "./facts";

export type AiSentence = { section: string; text: string; factIds: string[] };
export type CheckedSentence = AiSentence & { problems: string[] };

/** Numbers as written: 1,20,000 and 120000 count as the same number; 4.5 stays 4.5. */
export function numbersIn(text: string): string[] {
  return (text.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, "").replace(/\.0+$/, ""));
}

export function checkSentences(sentences: AiSentence[], facts: Fact[]): { sentences: CheckedSentence[]; passed: boolean } {
  const byId = new Map(facts.map((f) => [f.id, f]));
  const checked = sentences.map((s) => {
    const problems: string[] = [];
    const text = s.text.trim();
    if (!text) problems.push("Empty sentence.");

    const cited = [...new Set(s.factIds)];
    const unknown = cited.filter((id) => !byId.has(id));
    if (cited.length === 0) problems.push("Cites no fact.");
    if (unknown.length) problems.push(`Cites facts that don't exist: ${unknown.join(", ")}.`);

    const allowed = new Set(cited.flatMap((id) => (byId.has(id) ? numbersIn(byId.get(id)!.text) : [])));
    const added = numbersIn(text).filter((n) => !allowed.has(n));
    if (added.length) problems.push(`Has numbers or dates not in its cited facts: ${[...new Set(added)].join(", ")}.`);

    if (/https?:\/\/|www\.|\S+@\S+\.\S+/i.test(text)) problems.push("Contains a link or email address.");
    if (/^\s*(#|-|\*)|[<>]/.test(text)) problems.push("Contains formatting or markup.");

    return { ...s, text, factIds: cited, problems };
  });
  return { sentences: checked, passed: checked.length > 0 && checked.every((s) => s.problems.length === 0) };
}
