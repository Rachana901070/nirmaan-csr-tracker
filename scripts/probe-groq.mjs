// Diagnostic only (not part of the app): does Groq answer a donor-update-sized request reliably?
// Same fictional facts and JSON output shape as the Gemini probe. One attempt each, 20 s limit.
// Run from the project folder:  node --env-file=.env.local scripts/probe-groq.mjs
import Groq from "groq-sdk";

const MODELS = process.argv.slice(2).length ? process.argv.slice(2) : ["openai/gpt-oss-120b"];
const TRIES = 5;
const PAUSE_MS = Number(process.env.PROBE_PAUSE_MS ?? 4000); // stays under the free tier's 8K tokens per minute

const facts = Array.from({ length: 10 }, (_, i) =>
  `[F${i + 1}] Project: Demo Project ${i + 1} (Pune). Milestone: Classrooms set up in ${i + 2} schools. Planned due date: 15 Jan 2027. Latest status: On track. Recorded on 1 Dec 2026. Staff note: "Work progressing; ${i + 1} sites inspected."`,
).join("\n");
const prompt = `Donor: Demo Foundation (fictional)\nReporting period: 8 Sept 2026 to 8 Dec 2026\n\n<facts>\n[S1] Totals: 10 milestones, 10 on track.\n${facts}\n</facts>\n\nWrite the update as a list of sentences, each with its section and the IDs of the facts it uses.`;
const schema = {
  type: "object",
  properties: { sentences: { type: "array", items: { type: "object", properties: { section: { type: "string", enum: ["Summary", "Progress by project", "Delayed or at risk", "Next steps"] }, text: { type: "string" }, factIds: { type: "array", items: { type: "string" } } }, required: ["section", "text", "factIds"], additionalProperties: false } } },
  required: ["sentences"],
  additionalProperties: false,
};

const groq = new Groq({ timeout: Number(process.env.PROBE_TIMEOUT_MS ?? 20000), maxRetries: 0 });
for (const model of MODELS) {
  for (let t = 1; t <= TRIES; t++) {
    const started = Date.now();
    let result;
    try {
      const res = await groq.chat.completions.create({
        model,
        messages: [
          { role: "system", content: "Write a short donor progress update using only the facts given. Cite fact IDs for every sentence." },
          { role: "user", content: prompt },
        ],
        response_format: { type: "json_schema", json_schema: { name: "donor_update", strict: true, schema } },
        reasoning_effort: "low",
        max_completion_tokens: 6000,
      });
      const c = res.choices[0];
      const n = JSON.parse(c.message.content ?? "{}").sentences?.length ?? 0;
      result = `OK, ${n} sentences, finish ${c.finish_reason}, tokens ${res.usage?.prompt_tokens}+${res.usage?.completion_tokens}`;
    } catch (e) {
      result = e?.status ? `HTTP ${e.status}: ${String(e.message).slice(0, 90)}` : `NO REPLY / ${e?.name}: ${String(e?.message).slice(0, 60)}`;
    }
    console.log(`${model.padEnd(22)} try ${t}  ${String(Date.now() - started).padStart(6)} ms  ${result}`);
    await new Promise((r) => setTimeout(r, PAUSE_MS));
  }
}
