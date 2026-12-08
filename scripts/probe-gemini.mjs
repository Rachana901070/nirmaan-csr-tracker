// Diagnostic only (not part of the app): which Gemini model answers reliably right now?
// Sends a donor-update-sized request (fictional facts, same JSON output shape) N times per model,
// one attempt each, 20 s limit, and prints status and time. Uses your free quota: about 3 calls per model.
// Run from the project folder:  node --env-file=.env.local scripts/probe-gemini.mjs
import { GoogleGenAI, ThinkingLevel } from "@google/genai";

const MODELS = process.argv.slice(2).length ? process.argv.slice(2) : ["gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-3.5-flash-lite"];
const TRIES = 3;
const PAUSE_MS = Number(process.env.PROBE_PAUSE_MS ?? 5000); // stay under free-tier requests-per-minute limits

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

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { timeout: Number(process.env.PROBE_TIMEOUT_MS ?? 20000) } });
for (const model of MODELS) {
  for (let t = 1; t <= TRIES; t++) {
    const started = Date.now();
    let result;
    try {
      const res = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction: "Write a short donor progress update using only the facts given. Cite fact IDs for every sentence.",
          responseMimeType: "application/json",
          responseJsonSchema: schema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          maxOutputTokens: 8000,
        },
      });
      const n = JSON.parse(res.text ?? "{}").sentences?.length ?? 0;
      result = `OK, ${n} sentences, finish ${res.candidates?.[0]?.finishReason}`;
    } catch (e) {
      result = e?.status ? `HTTP ${e.status}: ${String(e.message).slice(0, 90)}` : `NO REPLY / ${e?.name}: ${String(e?.message).slice(0, 60)}`;
    }
    console.log(`${model.padEnd(24)} try ${t}  ${String(Date.now() - started).padStart(6)} ms  ${result}`);
    await new Promise((r) => setTimeout(r, PAUSE_MS));
  }
}
