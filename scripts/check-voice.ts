// Checks the voice-note rules that need no network (E2, E3, V6, V7, V11). Run: npm run check:voice
// Proves: the gate refuses silence, noise, gibberish and notes with no progress; the matcher never guesses and only
// matches the person's own active projects; and a refused or unclear note makes 0 speech-to-text calls (when the
// local checks fail) and 0 update-generation (LLM) calls. Uses the database for the runSuggestion and limit checks
// and deletes every row it creates.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { readFileSync } from "node:fs";
import { db } from "../lib/db";
import { config } from "../lib/config";
import { checkNote, hasProgressSignal } from "../lib/voice/gate";
import { fuzzyEqual, normalise, tokens } from "../lib/voice/normalise";
import { matchNote, type MatchOutcome, type ProjectCandidate } from "../lib/voice/match";
import { loadCandidates } from "../lib/voice/candidates";
import { readVoiceUpload, transcribeChecked } from "../lib/voice/upload";
import { VoiceError } from "../lib/voice/limits";
import type { Transcriber } from "../lib/voice/transcribe";
import { runSuggestionWith, type SuggestFn } from "../lib/ai/suggest";
import { vocabularyPrompt } from "../lib/voice/vocabulary";

let failed = 0;
const expect = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

// ---- Fixtures: Vikram's two real demo projects, plus made-up ones to cover each case.
const ms = (id: string, title: string, activities: string[] = [], completed = false) => ({ id, title, activities, completed, lastStatus: null });
const NASHIK: ProjectCandidate = {
  id: "p-nashik", name: "School WASH Upgrade, Nashik", location: "Nashik, Maharashtra", programName: "School WASH", state: "ACTIVE",
  milestones: [
    ms("m-survey", "Needs survey in 8 schools"),
    ms("m-toilets", "Toilet blocks built in 5 schools", ["Conduct school site assessments", "Procure construction materials", "Complete civil construction", "Install sanitation facilities", "Conduct final inspection", "Hand over blocks to school management committees"]),
    ms("m-handwash", "Handwashing stations installed", ["Agree station locations with each school", "Install stations and water connections", "Test water flow and drainage"]),
    ms("m-hygiene", "Hygiene sessions for 1,200 students"),
  ],
};
const SATARA: ProjectCandidate = {
  id: "p-satara", name: "Library and Reading Programme, Satara", location: "Satara, Maharashtra", programName: "Foundational Literacy", state: "ACTIVE",
  milestones: [
    ms("m-libs", "Libraries set up in 10 schools"),
    ms("m-volunteers", "Reading volunteers trained"),
    ms("m-baseline", "Reading-level baseline and endline", ["Train volunteers to run the reading test", "Run the baseline in all 10 schools", "Run the endline and compare"]),
    ms("m-handover", "Handover to school committees"),
  ],
};
const IGATPURI_ARCHIVED: ProjectCandidate = { id: "p-igat", name: "Solar Street Lights, Igatpuri", location: "Igatpuri, Maharashtra", programName: "Clean Energy", state: "ARCHIVED", milestones: [ms("m-solar", "Lights installed in 20 hamlets")] };
const TRIMBAK_HOLD: ProjectCandidate = { id: "p-trim", name: "Kitchen Gardens, Trimbak", location: "Trimbak, Maharashtra", programName: "Nutrition", state: "ON_HOLD", milestones: [ms("m-garden", "Gardens planted in 30 homes")] };
const SINNAR_WASH: ProjectCandidate = { ...NASHIK, id: "p-sinnar", name: "School WASH Upgrade, Sinnar", location: "Sinnar, Maharashtra", milestones: NASHIK.milestones.map((m) => ({ ...m, id: `${m.id}-s` })) };
const HUBBALLI: ProjectCandidate = {
  id: "p-hub", name: "Women's Tailoring Cooperative, Hubballi", location: "Dharwad, Karnataka", programName: "Entrepreneurship", state: "ACTIVE",
  milestones: [ms("m-members", "40 members trained"), ms("m-coop", "Cooperative registered"), ms("m-order", "First bulk order delivered", ["Confirm order quantities with the buyer", "Buy fabric and trims", "Cut, stitch and check quality", "Pack and deliver"]), ms("m-income", "Monthly income report")],
};
const VIKRAM = [NASHIK, SATARA, IGATPURI_ARCHIVED, TRIMBAK_HOLD];

const kindOf = (o: MatchOutcome) => o.kind;
const matched = (o: MatchOutcome, milestoneId: string) => o.kind === "matched" && o.milestone.id === milestoneId;

async function main() {
  // ---- Normalisation
  expect("Number words become digits", normalise("two out of five, twenty five percent") === "2 out 5 25 %".replace("out 5", "out of 5"), normalise("two out of five, twenty five percent"));
  expect("Place spellings fold (Nasik -> nashik, Hubli -> hubballi)", normalise("Nasik and Hubli") === "nashik and hubballi");
  expect("Plurals fold (blocks -> block, activities -> activity)", tokens("blocks activities").join(" ") === "block activity");
  expect("Fuzzy: one typo in a 6-letter word matches", fuzzyEqual("satarra", "satara"));
  expect("Fuzzy: never for short words or numbers", !fuzzyEqual("lab", "lap") && !fuzzyEqual("12", "13"));
  expect("Fuzzy: first letter must match", !fuzzyEqual("nashik", "kashik"));

  // ---- Gate (spoken and typed)
  const good = "cement late again, 2 of 5 blocks done, should finish by 30 dec";
  expect("A real note passes", checkNote(good).ok);
  expect("A long translated voice note passes", checkNote("In Nashik two out of five toilet blocks are completed. The remaining work is delayed because cement has not arrived.").ok);
  const gate = (t: string, segs = [] as Parameters<typeof checkNote>[1]) => { const r = checkNote(t, segs); return r.ok ? "ok" : r.reason; };
  expect("Silence (no_speech_prob high on most segments) -> silence", gate("Nashik blocks done 2", [{ no_speech_prob: 0.9 }, { no_speech_prob: 0.8 }, { no_speech_prob: 0.1 }]) === "silence");
  expect("Whisper phantom 'Thank you for watching.' -> silence", gate("Thank you for watching.", [{ no_speech_prob: 0.3, avg_logprob: -0.4 }]) === "silence");
  expect("Phantom 'Thank you.' alone -> silence", gate("Thank you.", [{ no_speech_prob: 0.2 }]) === "silence");
  expect("Phantom text is stripped from a real note", (() => { const r = checkNote("2 of 5 blocks done in Nashik. Thanks for watching!"); return r.ok && !/watching/i.test(r.text); })());
  expect("Low confidence (avg_logprob < -1) -> unclear", gate("blocks done 2 nashik", [{ avg_logprob: -1.4 }, { avg_logprob: -1.2 }]) === "unclear");
  expect("Looping output (compression_ratio > 2.4) -> unclear", gate("blocks done blocks done", [{ compression_ratio: 3.1 }]) === "unclear");
  expect("Repetition ('done' x7) -> unclear", gate("done done done done done done done") === "unclear");
  expect("Keyboard mashing -> refused", gate("asdf qwrt zxcv bnm") !== "ok", gate("asdf qwrt zxcv bnm"));
  expect("'hello hello testing' -> too_short", gate("hello hello testing") === "too_short");
  expect("Two words -> too_short", gate("blocks done") === "too_short");
  expect("No progress ('this is about the Nashik school project') -> no_progress", gate("this is about the Nashik school WASH project") === "no_progress");
  expect("A number counts as progress", hasProgressSignal("Nashik toilet blocks 3"));
  expect("Excluded words don't count as progress", !hasProgressSignal("Reading volunteers trained", new Set(tokens("Reading volunteers trained"))));

  // ---- Matcher
  const m1 = matchNote("In Nashik School WASH, two out of five toilet blocks have been completed. The remaining construction is delayed because cement has not arrived.", VIKRAM);
  expect("Exact: Nashik + toilet blocks -> matched", matched(m1, "m-toilets"), kindOf(m1));
  const m2 = matchNote("Nasik toilet blocks, 2 completed", VIKRAM);
  expect("Alias: 'Nasik' -> Nashik, toilet blocks", matched(m2, "m-toilets"), kindOf(m2));
  const m3 = matchNote("Satarra library, 12 reading volunteers are trained now, all done", VIKRAM);
  expect("Fuzzy: 'Satarra' -> Satara, reading volunteers", matched(m3, "m-volunteers"), kindOf(m3));
  const m4 = matchNote("Nashik handwashing stations, water flow tested and 3 are done", VIKRAM);
  expect("Milestone from title words: handwashing stations", matched(m4, "m-handwash"), kindOf(m4));
  const m5 = matchNote("School WASH toilet blocks, 3 completed", [NASHIK, SINNAR_WASH, SATARA]);
  expect("Two projects with the same name words -> ambiguous_project", m5.kind === "ambiguous_project" && m5.projects.length === 2, kindOf(m5));
  const m6 = matchNote("Nashik, the stations and the blocks are done", VIKRAM);
  expect("Two milestones equally likely -> ambiguous_milestone, nothing chosen", m6.kind === "ambiguous_milestone" && m6.milestones.length === 2, kindOf(m6));
  const m7 = matchNote("Digital skills lab in Pune, 30 computers installed", VIKRAM);
  expect("Another Ops Manager's project (Pune) -> no_project", m7.kind === "no_project", kindOf(m7));
  const m8 = matchNote("Igatpuri solar street lights, 20 installed", VIKRAM);
  expect("Archived project named -> ineligible_project", m8.kind === "ineligible_project" && m8.state === "ARCHIVED", kindOf(m8));
  const m9 = matchNote("Trimbak kitchen gardens, 12 planted", VIKRAM);
  expect("On-hold project named -> ineligible_project", m9.kind === "ineligible_project" && m9.state === "ON_HOLD", kindOf(m9));
  const m10 = matchNote("The work is going well, 5 are done", VIKRAM);
  expect("No project named -> no_project", m10.kind === "no_project", kindOf(m10));
  const m11 = matchNote("Nashik, the painting is finished", VIKRAM);
  expect("Project but no milestone -> no_milestone", m11.kind === "no_milestone" && m11.project.id === "p-nashik", kindOf(m11));
  const m12 = matchNote("Nashik toilet blocks in 5 schools", VIKRAM);
  expect("Only names (the 5 is the title's) -> no_progress", m12.kind === "no_progress", kindOf(m12));
  const m13 = matchNote("The first bulk order is delivered to the buyer", [HUBBALLI]);
  expect("Only project (V8): matched with onlyProject, milestone still identified", m13.kind === "matched" && m13.onlyProject && m13.milestone.id === "m-order", kindOf(m13));
  const m14 = matchNote("Everything is going well, 3 done", [HUBBALLI]);
  expect("Only project but no milestone -> no_milestone (never guessed)", m14.kind === "no_milestone" && m14.onlyProject, kindOf(m14));
  const m15 = matchNote("Thank you for watching.", VIKRAM, [{ no_speech_prob: 0.4 }]);
  expect("Phantom transcript -> refused before matching", m15.kind === "silence", kindOf(m15));
  const m16 = matchNote("Hubli tailoring, 40 members trained, done", VIKRAM);
  expect("Hubballi is not Vikram's -> no_project", m16.kind === "no_project", kindOf(m16));
  const m17 = matchNote("Nashik toilet blocks 3 done", [{ ...NASHIK, milestones: NASHIK.milestones.map((m) => (m.id === "m-toilets" ? { ...m, completed: true } : m)) }, SATARA]);
  expect("A completed milestone can still be matched (ranked lower)", matched(m17, "m-toilets"), kindOf(m17));

  // ---- Matcher has no LLM: its modules import no model client
  for (const f of ["lib/voice/match.ts", "lib/voice/gate.ts", "lib/voice/normalise.ts"]) {
    const src = readFileSync(f, "utf8");
    expect(`${f} imports no AI or speech client`, !/groq-sdk|lib\/ai\/|\.\/transcribe|openai|anthropic/.test(src));
  }

  // ---- Database-backed checks
  const vikram = await db.user.findFirstOrThrow({ where: { name: { startsWith: "Vikram" } } });
  const ananya = await db.user.findFirstOrThrow({ where: { name: { startsWith: "Ananya" } } });
  const start = new Date();
  try {
    // Candidates are the person's own projects only.
    const cands = await loadCandidates(vikram.id);
    const ananyaProjects = await db.project.findMany({ where: { operationsManagerId: ananya.id }, select: { id: true } });
    expect("Candidates hold only the person's own projects", cands.length > 0 && cands.every((c) => !ananyaProjects.some((a) => a.id === c.id)));
    const real = matchNote("Pune digital skills lab, 30 computers installed and done", cands);
    expect("Real data: Ananya's Pune project can't match for Vikram", real.kind === "no_project" || real.kind === "no_milestone" && real.project.name.includes("Nashik") === false, real.kind);
    const realOk = matchNote("Nasik toilet blocks, two of five completed, rest delayed", cands);
    expect("Real data: Vikram's Nashik toilet blocks matches", realOk.kind === "matched" && realOk.milestone.title.startsWith("Toilet blocks"), realOk.kind);
    expect("Vocabulary prompt names the projects and stays short", (() => { const p = vocabularyPrompt(cands); return p.includes("Nashik") && p.length <= 700; })());

    // runSuggestion: gate-failing notes make 0 LLM calls and log INPUT_REJECTED (V11).
    const milestone = await db.milestone.findFirstOrThrow({ where: { project: { operationsManagerId: vikram.id, state: "ACTIVE" } }, select: { id: true } });
    let llmCalls = 0;
    const spy: SuggestFn = async () => {
      llmCalls++;
      return { ok: false, kind: "ERROR", error: "spy (no network)" };
    };
    const user = { id: vikram.id, name: vikram.name, role: vikram.role };
    for (const bad of ["hello hello testing", "asdf qwrt zxcv bnm", "this is about the Nashik school WASH project", "done done done done done done done", "Thank you for watching."]) {
      const r = await runSuggestionWith(spy, user, milestone.id, bad);
      expect(`Suggest refuses "${bad}" with INPUT_REJECTED`, r.status === "INPUT_REJECTED" && r.suggestion === null, r.status);
    }
    expect("0 LLM calls for every refused note", llmCalls === 0, `${llmCalls} calls`);
    const passed = await runSuggestionWith(spy, user, milestone.id, good);
    expect("A valid note does reach the model (spy called once)", llmCalls === 1 && passed.status === "ERROR", `${llmCalls} calls`);
    const rejectedRows = await db.aiRun.count({ where: { userId: vikram.id, feature: "SUGGEST_UPDATE", status: "INPUT_REJECTED", createdAt: { gte: start } } });
    expect("Each refusal is logged as INPUT_REJECTED (5 rows)", rejectedRows === 5, String(rejectedRows));

    // Speech-to-text: local and limit failures make 0 STT calls.
    let sttCalls = 0;
    const sttSpy: Transcriber = async () => {
      sttCalls++;
      return { ok: true, text: "2 of 5 toilet blocks done in Nashik", segments: [], language: "english", durationSec: 4, model: "spy" };
    };
    const upload = (durationMs: number, type = "audio/webm", size = 2000) => {
      const form = new FormData();
      form.append("audio", new Blob([new Uint8Array(size).map((_, i) => (i * 7 + durationMs) % 251)], { type }), "note.webm");
      form.append("durationMs", String(durationMs));
      return new Request("http://localhost/api/voice/match", { method: "POST", body: form });
    };
    const refused = async (req: Request) => readVoiceUpload(req).then(() => "accepted", (e) => (e instanceof VoiceError ? e.code : String(e)));
    expect("Under 1.5 s is refused before any call", (await refused(upload(900))) === "too_short");
    expect("Over the length limit is refused", (await refused(upload((config.voice.maxSeconds + 5) * 1000))) === "too_long");
    expect("A non-audio type is refused", (await refused(upload(4000, "application/pdf"))) === "bad_type");
    expect("Over 2 MB is refused", (await refused(upload(4000, "audio/webm", config.voice.maxBytes + 10))) === "too_large");
    expect("0 STT calls for refused uploads", sttCalls === 0, `${sttCalls} calls`);

    // Rate limit (V6): at the limit, the next call is refused without calling STT.
    const fill = Array.from({ length: config.voice.limitPer5Min }, (_, i) => ({ feature: "VOICE_TRANSCRIBE" as const, model: "test", status: "SUCCESS" as const, userId: vikram.id, input: { sha256: `fill-${i}` } }));
    await db.aiRun.createMany({ data: fill });
    const atLimit = await readVoiceUpload(upload(4000));
    const limited = await transcribeChecked({ userId: vikram.id, upload: atLimit, prompt: "", context: { mode: "match" }, transcriber: sttSpy }).then(() => "called", (e) => (e instanceof VoiceError ? e.code : String(e)));
    expect(`The ${config.voice.limitPer5Min + 1}th voice note in 5 minutes is refused`, limited === "rate_limited", limited);
    expect("0 STT calls when rate-limited", sttCalls === 0, `${sttCalls} calls`);
    await db.aiRun.deleteMany({ where: { userId: vikram.id, feature: "VOICE_TRANSCRIBE", model: "test", createdAt: { gte: start } } });

    // A good upload calls STT once and logs one VOICE_TRANSCRIBE row; the same audio again within 30 s is a duplicate.
    const okUpload = await readVoiceUpload(upload(4000));
    const ok = await transcribeChecked({ userId: vikram.id, upload: okUpload, prompt: "", context: { mode: "match" }, transcriber: sttSpy });
    expect("A valid upload calls STT once", ok.ok && sttCalls === 1, `${sttCalls} calls`);
    const dup = await transcribeChecked({ userId: vikram.id, upload: okUpload, prompt: "", context: { mode: "match" }, transcriber: sttSpy }).then(() => "called", (e) => (e instanceof VoiceError ? e.code : String(e)));
    expect("The same recording again within 30 s is refused, no STT call", dup === "duplicate" && sttCalls === 1, dup);
    const row = await db.aiRun.findFirst({ where: { userId: vikram.id, feature: "VOICE_TRANSCRIBE", createdAt: { gte: start } }, orderBy: { createdAt: "desc" } });
    expect("STT call is logged as VOICE_TRANSCRIBE, separate from LLM calls", row?.status === "SUCCESS" && row.model === "spy");
    expect("No audio is stored: the log holds only hash, size, type and length", !!row && Object.keys(row.input as object).sort().join() === "bytes,durationMs,mime,mode,sha256", Object.keys((row?.input ?? {}) as object).join());

    // STT text that fails the gate is logged INPUT_REJECTED and goes no further.
    const noisy: Transcriber = async () => ({ ok: true, text: "Thank you for watching.", segments: [{ no_speech_prob: 0.9 }], language: "english", durationSec: 3, model: "spy" });
    const g = await transcribeChecked({ userId: vikram.id, upload: await readVoiceUpload(upload(4100)), prompt: "", context: { mode: "match" }, transcriber: noisy });
    expect("Noise transcript -> refused (silence) and logged INPUT_REJECTED", !g.ok && g.code === "silence" && !!g.runId && (await db.aiRun.findUnique({ where: { id: g.runId } }))?.status === "INPUT_REJECTED");
  } finally {
    await db.aiRun.deleteMany({ where: { userId: vikram.id, createdAt: { gte: start }, feature: { in: ["VOICE_TRANSCRIBE", "SUGGEST_UPDATE"] } } });
  }

  console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
  process.exitCode = failed ? 1 : 0;
}

main().finally(() => db.$disconnect());
