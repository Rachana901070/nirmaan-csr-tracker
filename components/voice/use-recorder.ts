"use client";

// Voice notes (E2, E3): browser recording with MediaRecorder (webm/opus, or mp4/aac on iPhone and Safari).
// Local checks before anything is uploaded: at least 1.5 s, at most 60 s (stops by itself), and not silent
// (Web Audio loudness). A recording that fails them never leaves the phone, so it costs nothing.
import { useCallback, useEffect, useRef, useState } from "react";

export type RecorderState = "idle" | "requesting" | "recording";
export type LocalProblem = "denied" | "no_microphone" | "insecure" | "unsupported" | "too_short" | "silent" | "failed";

export const LOCAL_MESSAGES: Record<LocalProblem, string> = {
  denied: "The microphone is blocked. Allow it in your browser's site settings, or type your note.",
  no_microphone: "No microphone was found on this device. Type your note instead.",
  insecure: "The microphone only works on a secure (https) page. Type your note instead.",
  unsupported: "This browser can't record voice notes. Type your note instead.",
  too_short: "That was too short. Record for at least 2 seconds and say what has happened.",
  silent: "We didn't hear anything. Try again closer to the phone.",
  failed: "Recording stopped unexpectedly. Please try again.",
};

const MIN_MS = 1500;
const SILENCE_RMS = 0.015; // below this a 100 ms frame counts as quiet
const MIN_VOICED_FRAMES = 4; // at least 0.4 s of sound in the whole recording

function pickMime(): string {
  if (typeof MediaRecorder === "undefined") return "";
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported?.(t)) return t;
  }
  return "";
}

export function recorderSupported(): boolean {
  return typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

export function useRecorder(opts: { maxSeconds: number; onComplete: (blob: Blob, durationMs: number) => void; onProblem: (p: LocalProblem) => void }) {
  const [state, setState] = useState<RecorderState>("idle");
  const [elapsedMs, setElapsedMs] = useState(0);
  const r = useRef<{
    rec?: MediaRecorder;
    stream?: MediaStream;
    ctx?: AudioContext;
    timer?: ReturnType<typeof setInterval>;
    started: number;
    voiced: number;
    chunks: Blob[];
    cancelled: boolean;
  }>({ started: 0, voiced: 0, chunks: [], cancelled: false });
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });

  const release = useCallback(() => {
    const x = r.current;
    if (x.timer) clearInterval(x.timer);
    x.stream?.getTracks().forEach((t) => t.stop());
    x.ctx?.close().catch(() => {});
    x.timer = undefined;
    x.stream = undefined;
    x.ctx = undefined;
  }, []);

  const stop = useCallback(() => {
    const rec = r.current.rec;
    if (rec && rec.state !== "inactive") rec.stop();
  }, []);

  const cancel = useCallback(() => {
    r.current.cancelled = true;
    stop();
    release();
    setState("idle");
    setElapsedMs(0);
  }, [stop, release]);

  const start = useCallback(async () => {
    if (!window.isSecureContext) return optsRef.current.onProblem("insecure");
    if (!recorderSupported()) return optsRef.current.onProblem("unsupported");
    setState("requesting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    } catch (e) {
      setState("idle");
      const name = (e as DOMException)?.name;
      return optsRef.current.onProblem(name === "NotFoundError" || name === "OverconstrainedError" ? "no_microphone" : name === "NotAllowedError" || name === "SecurityError" ? "denied" : "failed");
    }
    const x = r.current;
    x.stream = stream;
    x.chunks = [];
    x.voiced = 0;
    x.cancelled = false;

    // Loudness: sample the level every 100 ms and count frames with sound in them.
    let analyser: AnalyserNode | null = null;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      x.ctx = new Ctx();
      analyser = x.ctx.createAnalyser();
      analyser.fftSize = 2048;
      x.ctx.createMediaStreamSource(stream).connect(analyser);
    } catch {
      analyser = null; // no Web Audio: skip the local silence check; the server gate still catches silence
    }
    const buf = new Float32Array(2048);

    const mime = pickMime();
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32_000 } : undefined);
    } catch {
      release();
      setState("idle");
      return optsRef.current.onProblem("unsupported");
    }
    x.rec = rec;
    rec.ondataavailable = (ev) => {
      if (ev.data.size > 0) x.chunks.push(ev.data);
    };
    rec.onerror = () => {
      x.cancelled = true;
      release();
      setState("idle");
      optsRef.current.onProblem("failed");
    };
    rec.onstop = () => {
      const duration = Date.now() - x.started;
      release();
      setState("idle");
      setElapsedMs(0);
      if (x.cancelled) return;
      if (duration < MIN_MS) return optsRef.current.onProblem("too_short");
      if (analyser && x.voiced < MIN_VOICED_FRAMES) return optsRef.current.onProblem("silent");
      const blob = new Blob(x.chunks, { type: (rec.mimeType || mime || "audio/webm").split(";")[0] });
      optsRef.current.onComplete(blob, duration);
    };
    // A phone call or a lost microphone ends the track: stop cleanly and keep what was said.
    stream.getAudioTracks().forEach((t) => (t.onended = () => stop()));

    x.started = Date.now();
    rec.start(1000);
    setState("recording");
    x.timer = setInterval(() => {
      const ms = Date.now() - x.started;
      setElapsedMs(ms);
      if (analyser) {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        if (Math.sqrt(sum / buf.length) > SILENCE_RMS) x.voiced++;
      }
      if (ms >= optsRef.current.maxSeconds * 1000) stop();
    }, 100);
  }, [release, stop]);

  // Leaving the page or locking the phone while recording stops it; unmounting drops it.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") stop();
    };
    document.addEventListener("visibilitychange", onHide);
    const x = r.current;
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      x.cancelled = true;
      const rec = x.rec;
      if (rec && rec.state !== "inactive") rec.stop();
      release();
    };
  }, [stop, release]);

  return { state, elapsedMs, start, stop, cancel };
}
