// npm run check:voice-api (E2, E3). The voice APIs against the running app: who may call them, what they refuse,
// that only the person's own active projects can match, the rate limit, and that nothing is ever saved.
// Needs the app running with DEMO_MODE=true and VOICE_FAKE_TRANSCRIBER=true (never in production), so no real
// speech-to-text call is made: the "audio" sent here is text the fake transcriber reads back.
// Cleans up: deletes only the log rows the fake transcriber wrote, and restores the one project it puts on hold.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { db } from "../lib/db";
import { config } from "../lib/config";
import { sessionCookie } from "./lib/session";

const base = process.env.CHECK_BASE_URL ?? "http://localhost:3000";
let failed = 0;
function expect(label: string, ok: boolean, detail?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok || detail === undefined ? "" : ` (${JSON.stringify(detail)})`}`);
  if (!ok) failed++;
}

let nonce = 0;
function fakeAudio(result: { text: string; segments?: unknown[] } | "FAKE-ERROR", type = "audio/webm") {
  const body = result === "FAKE-ERROR" ? `FAKE-ERROR ${nonce++}` : `FAKE:${JSON.stringify({ ...result, nonce: nonce++ })}`;
  return new Blob([body], { type });
}
function voiceForm(audio: Blob, fields: Record<string, string> = {}, durationMs = 5000) {
  const f = new FormData();
  f.append("audio", audio, "note.webm");
  f.append("durationMs", String(durationMs));
  for (const [k, v] of Object.entries(fields)) f.append(k, v);
  return f;
}
const post = (path: string, cookie: string | null, body: FormData | object) =>
  fetch(`${base}${path}`, {
    method: "POST",
    headers: { origin: base, ...(cookie ? { cookie } : {}), ...(body instanceof FormData ? {} : { "Content-Type": "application/json" }) },
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
const GOOD = { text: "In Nashik two out of five toilet blocks are completed. The rest is delayed because cement has not arrived." };

async function main() {
  const up = await fetch(`${base}/api/health`).then((r) => r.ok).catch(() => false);
  if (!up) throw new Error(`The app isn't running at ${base}.`);
  const vikram = await db.user.findFirstOrThrow({ where: { name: { startsWith: "Vikram" } } });
  const ananya = await db.user.findFirstOrThrow({ where: { name: { startsWith: "Ananya" } } });
  const partnerships = await db.user.findFirstOrThrow({ where: { role: "PARTNERSHIPS" } });
  const viewer = await db.user.findFirst({ where: { role: { notIn: ["PARTNERSHIPS", "OPERATIONS_MANAGER"] } } });
  const own = await db.milestone.findFirstOrThrow({ where: { title: { startsWith: "Toilet blocks" }, project: { operationsManagerId: vikram.id } }, select: { id: true } });
  const other = await db.milestone.findFirstOrThrow({ where: { project: { operationsManagerId: ananya.id } }, select: { id: true, projectId: true } });
  const satara = await db.project.findFirstOrThrow({ where: { name: { contains: "Satara" }, operationsManagerId: vikram.id }, select: { id: true, state: true } });
  await db.aiRun.deleteMany({ where: { model: "fake-whisper" } });

  const progressBefore = await db.progressUpdate.count();
  const vk = await sessionCookie(base, vikram.id);
  const pk = await sessionCookie(base, partnerships.id);

  try {
    // 1. Who may call
    expect("Signed out: transcribe is 401", (await post("/api/voice/transcribe", null, voiceForm(fakeAudio(GOOD), { milestoneId: own.id }))).status === 401);
    expect("Partnerships: transcribe is 403", (await post("/api/voice/transcribe", pk, voiceForm(fakeAudio(GOOD), { milestoneId: own.id }))).status === 403);
    expect("Partnerships: match is 403", (await post("/api/voice/match", pk, { text: GOOD.text })).status === 403);
    if (viewer) {
      const vc = await sessionCookie(base, viewer.id);
      expect(`${viewer.role}: match is 403`, (await post("/api/voice/match", vc, { text: GOOD.text })).status === 403);
    }

    // 2. E2 transcribe
    const t1 = await post("/api/voice/transcribe", vk, voiceForm(fakeAudio(GOOD), { milestoneId: own.id }));
    const j1 = await t1.json();
    expect("Own milestone: English text comes back", t1.status === 200 && j1.ok && /toilet blocks/.test(j1.text), j1);
    const t2 = await post("/api/voice/transcribe", vk, voiceForm(fakeAudio(GOOD), { milestoneId: other.id }));
    expect("Another Ops Manager's milestone: 403, no call made", t2.status === 403);
    const silence = await post("/api/voice/transcribe", vk, voiceForm(fakeAudio({ text: "Thank you for watching.", segments: [{ no_speech_prob: 0.92 }] }), { milestoneId: own.id }));
    const js = await silence.json();
    expect("Silence transcript: 422 silence, no text returned", silence.status === 422 && js.code === "silence" && !js.text, js);
    const noProg = await post("/api/voice/transcribe", vk, voiceForm(fakeAudio({ text: "This is about the Nashik school WASH project." }), { milestoneId: own.id }));
    const jn = await noProg.json();
    expect("No progress: 422 no_progress, text returned for editing", noProg.status === 422 && jn.code === "no_progress" && typeof jn.text === "string", jn);
    expect("Wrong type: 415", (await post("/api/voice/transcribe", vk, voiceForm(fakeAudio(GOOD, "application/pdf"), { milestoneId: own.id }))).status === 415);
    const big = new Blob([new Uint8Array(config.voice.maxBytes + 1024)], { type: "audio/webm" });
    expect("Over 2 MB: 413", (await post("/api/voice/transcribe", vk, voiceForm(big, { milestoneId: own.id }))).status === 413);
    const short = await post("/api/voice/transcribe", vk, voiceForm(fakeAudio(GOOD), { milestoneId: own.id }, 800));
    expect("Under 1.5 s: 422 too_short", short.status === 422 && (await short.json()).code === "too_short");
    const err = await post("/api/voice/transcribe", vk, voiceForm(fakeAudio("FAKE-ERROR"), { milestoneId: own.id }));
    expect("Speech service failure: 502 stt_failed with a retry message", err.status === 502 && (await err.json()).code === "stt_failed");
    const same = fakeAudio(GOOD);
    await post("/api/voice/transcribe", vk, voiceForm(same, { milestoneId: own.id }));
    const dup = await post("/api/voice/transcribe", vk, voiceForm(same, { milestoneId: own.id }));
    expect("Same recording twice within 30 s: 409 duplicate", dup.status === 409 && (await dup.json()).code === "duplicate");

    const rows = await db.aiRun.findMany({ where: { userId: vikram.id, model: "fake-whisper" }, select: { feature: true, status: true, input: true } });
    expect("Every speech-to-text call logged as VOICE_TRANSCRIBE", rows.length >= 4 && rows.every((r) => r.feature === "VOICE_TRANSCRIBE"), rows.length);
    expect("Refused transcripts logged INPUT_REJECTED", rows.filter((r) => r.status === "INPUT_REJECTED").length === 2);

    // 3. E3 match
    const m1 = await post("/api/voice/match", vk, voiceForm(fakeAudio(GOOD)));
    const mj1 = await m1.json();
    expect("Match: Nashik toilet blocks found, for confirmation", m1.status === 200 && mj1.outcome?.kind === "matched" && mj1.outcome.milestone.id === own.id, mj1.outcome);
    const ananyaIds = (await db.project.findMany({ where: { operationsManagerId: ananya.id }, select: { id: true, milestones: { select: { id: true } } } })).flatMap((p) => [p.id, ...p.milestones.map((m) => m.id)]);
    const m2 = await post("/api/voice/match", vk, { text: "Digital skills lab in Pune, 30 computers installed and done" });
    const mj2 = await m2.json();
    expect("Match: Ananya's project can't be found by Vikram", m2.status === 200 && mj2.outcome.kind !== "matched" && !ananyaIds.some((id) => JSON.stringify(mj2).includes(id)), mj2.outcome);
    const m3 = await post("/api/voice/match", vk, { text: "Nashik, the stations and the blocks are done" });
    const mj3 = await m3.json();
    expect("Match: two likely milestones -> ambiguous, nothing chosen", mj3.outcome.kind === "ambiguous_milestone" && mj3.outcome.milestones.length >= 2, mj3.outcome);
    const m4 = await post("/api/voice/match", vk, { text: "hello hello testing" });
    expect("Match: filler -> refused (too_short)", (await m4.json()).outcome.kind === "too_short");
    await db.project.update({ where: { id: satara.id }, data: { state: "ON_HOLD" } });
    const m5 = await post("/api/voice/match", vk, { text: "Satara library, 12 reading volunteers trained, done" });
    const mj5 = await m5.json();
    expect("Match: an on-hold project is never offered", mj5.outcome.kind === "ineligible_project", mj5.outcome);
    await db.project.update({ where: { id: satara.id }, data: { state: satara.state } });
    expect("Match: edited text over 1,000 characters is refused", (await post("/api/voice/match", vk, { text: "done ".repeat(260) })).status === 400);

    // 4. The suggest route runs the same gate first (V11): no LLM call for a refused note.
    const llmBefore = await db.aiRun.count({ where: { userId: vikram.id, feature: "SUGGEST_UPDATE", status: { not: "INPUT_REJECTED" } } });
    const s1 = await post(`/api/milestones/${own.id}/suggest`, vk, { quickNote: "hello hello testing" });
    const sj1 = await s1.json();
    const llmAfter = await db.aiRun.count({ where: { userId: vikram.id, feature: "SUGGEST_UPDATE", status: { not: "INPUT_REJECTED" } } });
    expect("Suggest with a refused note: INPUT_REJECTED and no model call", sj1.status === "INPUT_REJECTED" && llmAfter === llmBefore, sj1.status);
    await db.aiRun.deleteMany({ where: { id: sj1.runId } });
    const s2 = await post(`/api/milestones/${other.id}/suggest`, vk, { quickNote: GOOD.text });
    expect("Suggest on another Ops Manager's milestone: 403", s2.status === 403);

    // 5. Rate limit (V6)
    const used = await db.aiRun.count({ where: { userId: vikram.id, feature: "VOICE_TRANSCRIBE", createdAt: { gte: new Date(Date.now() - 5 * 60_000) } } });
    for (let i = used; i < config.voice.limitPer5Min; i++) await post("/api/voice/transcribe", vk, voiceForm(fakeAudio(GOOD), { milestoneId: own.id }));
    const limited = await post("/api/voice/transcribe", vk, voiceForm(fakeAudio(GOOD), { milestoneId: own.id }));
    expect(`Rate limit: the ${config.voice.limitPer5Min + 1}th note in 5 minutes is 429`, limited.status === 429 && (await limited.json()).code === "rate_limited");
    const count5 = await db.aiRun.count({ where: { userId: vikram.id, feature: "VOICE_TRANSCRIBE", createdAt: { gte: new Date(Date.now() - 5 * 60_000) } } });
    expect("Rate limit: no call beyond the limit", count5 === config.voice.limitPer5Min, count5);

    // 6. Nothing saved
    expect("No progress update was saved by any voice call", (await db.progressUpdate.count()) === progressBefore);
  } finally {
    await db.project.update({ where: { id: satara.id }, data: { state: satara.state } });
    await db.aiRun.deleteMany({ where: { model: "fake-whisper" } });
  }

  console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
  process.exitCode = failed ? 1 : 0;
}

main().finally(() => db.$disconnect());
