"use client";

// Voice notes (E2, E3): the shared recorder with every state. Record, Stop, Cancel; then processing with Cancel;
// errors with Retry (same recording, when the service failed), Record again, Type instead (where the page offers it)
// and Cancel, so there is always a way out. It never saves anything: it hands the server's answer to the page.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { IconMic, IconRotateCcw, IconSquare } from "@/components/ui/icons";
import { LOCAL_MESSAGES, recorderSupported, useRecorder } from "./use-recorder";

export type VoiceReply = { ok: true; text: string; [k: string]: unknown };
type Failure = { message: string; retrySame: boolean };

const RETRY_SAME = new Set(["stt_failed", "stt_timeout", "busy", "network", "server"]);

const noopSubscribe = () => () => {};

function clock(ms: number) {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function VoiceRecorder(props: {
  endpoint: string;
  fields?: Record<string, string>;
  maxSeconds: number;
  idleLabel: string;
  processingLabel?: string;
  onReply: (reply: VoiceReply) => void;
  /** The server refused the note but sent its text back (too short, no progress), so the person can add to it. */
  onRejectedText?: (text: string) => void;
  onTypeInstead?: () => void;
  onBusyChange?: (busy: boolean) => void;
  hint?: React.ReactNode;
  /** Portal refinements, section 7: a large filled Record button and a clearer "microphone on" state (Quick voice update). */
  prominent?: boolean;
}) {
  const { endpoint, fields, maxSeconds, onReply, onRejectedText, onBusyChange } = props;
  // null while rendering on the server; then whether this browser can record at all.
  const supported = useSyncExternalStore(noopSubscribe, recorderSupported, () => null);
  const [processing, setProcessing] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const last = useRef<{ blob: Blob; durationMs: number } | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  async function upload(blob: Blob, durationMs: number) {
    last.current = { blob, durationMs };
    setFailure(null);
    setProcessing(true);
    const controller = new AbortController();
    abort.current = controller;
    try {
      const form = new FormData();
      form.append("audio", blob, `note.${blob.type.includes("mp4") ? "mp4" : blob.type.includes("ogg") ? "ogg" : "webm"}`);
      form.append("durationMs", String(Math.round(durationMs)));
      for (const [k, v] of Object.entries(fields ?? {})) form.append(k, v);
      const res = await fetch(endpoint, { method: "POST", body: form, signal: controller.signal });
      const json = await res.json().catch(() => ({ ok: false, code: "server", error: `Something went wrong (error ${res.status}). Please try again.` }));
      if (res.ok && json.ok) {
        last.current = null;
        onReply(json as VoiceReply);
      } else {
        const code = String(json.code ?? (res.status >= 500 ? "server" : "error"));
        if (typeof json.text === "string" && json.text && onRejectedText) onRejectedText(json.text);
        setFailure({ message: json.error ?? "Something went wrong. Please try again.", retrySame: RETRY_SAME.has(code) });
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return; // cancelled by the person
      setFailure({ message: "No connection. Check your signal and retry, or type your note.", retrySame: true });
    } finally {
      if (abort.current === controller) abort.current = null;
      setProcessing(false);
    }
  }

  const rec = useRecorder({
    maxSeconds,
    onComplete: (blob, ms) => void upload(blob, ms),
    onProblem: (p) => setFailure({ message: LOCAL_MESSAGES[p], retrySame: false }),
  });

  const busy = rec.state !== "idle" || processing;
  useEffect(() => onBusyChange?.(busy), [busy, onBusyChange]);

  if (supported === false) return null; // no MediaRecorder: typing still works, and nothing looks broken
  if (supported === null) return <div className="h-9" aria-hidden="true" />;

  if (rec.state === "recording") {
    return (
      <div className={`flex flex-wrap items-center gap-2 ${props.prominent ? "rounded-xl bg-red-50 px-3 py-2.5 ring-1 ring-inset ring-red-200" : ""}`} role="group" aria-label="Recording voice note">
        <span className={`inline-flex items-center gap-2 font-medium tabular-nums ${props.prominent ? "text-body text-red-900" : "text-sm"}`} aria-live="polite">
          <span className={`${props.prominent ? "size-3" : "size-2.5"} animate-pulse rounded-full bg-red-600`} aria-hidden="true" />
          {props.prominent && <span>Microphone on ·</span>}
          Recording {clock(rec.elapsedMs)} / {clock(maxSeconds * 1000)}
        </span>
        <Button type="button" size={props.prominent ? "default" : "sm"} onClick={rec.stop}>
          <IconSquare size={14} /> Stop
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={rec.cancel}>
          Cancel
        </Button>
      </div>
    );
  }

  if (processing) {
    return (
      <div className="flex flex-wrap items-center gap-2" aria-live="polite">
        <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <span className="size-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700" aria-hidden="true" />
          {props.processingLabel ?? "Turning your voice note into English…"}
        </span>
        <Button type="button" size="sm" variant="ghost" onClick={() => abort.current?.abort()}>
          Cancel
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {failure && (
        <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="alert">
          <p>{failure.message}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {failure.retrySame && (
              <Button type="button" size="sm" variant="outline" onClick={() => last.current && upload(last.current.blob, last.current.durationMs)}>
                <IconRotateCcw size={14} /> Retry
              </Button>
            )}
            <Button type="button" size="sm" variant={failure.retrySame ? "ghost" : "outline"} onClick={() => { last.current = null; setFailure(null); void rec.start(); }}>
              <IconMic size={14} /> Record again
            </Button>
            {props.onTypeInstead && (
              <Button type="button" size="sm" variant="ghost" onClick={() => { setFailure(null); props.onTypeInstead?.(); }}>
                Type instead
              </Button>
            )}
            <Button type="button" size="sm" variant="ghost" onClick={() => { last.current = null; setFailure(null); }}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {!failure && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {props.prominent ? (
            <button type="button" disabled={rec.state === "requesting"} onClick={() => void rec.start()}
              className="inline-flex h-12 items-center gap-2.5 rounded-full bg-brand px-6 text-body font-semibold text-white shadow-md transition-colors hover:bg-brand-strong disabled:opacity-60">
              <IconMic size={20} /> {rec.state === "requesting" ? "Allow the microphone…" : props.idleLabel}
            </button>
          ) : (
            <Button type="button" size="sm" variant="outline" disabled={rec.state === "requesting"} onClick={() => void rec.start()}>
              <IconMic size={16} /> {rec.state === "requesting" ? "Allow the microphone…" : props.idleLabel}
            </Button>
          )}
          {props.hint && <span className="text-xs text-muted-foreground">{props.hint}</span>}
        </div>
      )}
    </div>
  );
}
