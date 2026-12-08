// Turns checked AI sentences into the donor update text format used everywhere else
// ("## " section, "- " bullet, plain paragraph). Fact IDs are for reviewers only and are not in the text.
import { TEMPLATE_SECTIONS } from "@/lib/donor-update/template";
import type { AiSentence } from "./checks";

export function renderNarrative(sentences: AiSentence[]): string {
  const lines: string[] = [];
  for (const section of TEMPLATE_SECTIONS) {
    const inSection = sentences.filter((s) => s.section === section).map((s) => s.text.trim());
    if (inSection.length === 0) continue;
    if (lines.length) lines.push("");
    lines.push(`## ${section}`);
    if (section === "Summary") lines.push(inSection.join(" "));
    else for (const t of inSection) lines.push(`- ${t}`);
  }
  return lines.join("\n");
}
