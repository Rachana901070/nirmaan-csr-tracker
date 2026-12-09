// Voice notes: the Whisper prompt. Names Whisper should spell the way the portal does (project names, places,
// milestone titles). Whisper reads up to 224 tokens of prompt; we keep it well under that.
const MAX_CHARS = 700;

export function vocabularyPrompt(projects: { name: string; location: string; milestones?: { title: string }[] }[]): string {
  const parts: string[] = [];
  for (const p of projects) parts.push(`${p.name}, ${p.location}.`);
  for (const p of projects) for (const m of p.milestones ?? []) parts.push(`${m.title}.`);
  let out = "Progress update on a CSR project.";
  for (const part of parts) {
    if (out.length + part.length + 1 > MAX_CHARS) break;
    out += ` ${part}`;
  }
  return out;
}
