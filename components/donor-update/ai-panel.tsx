"use client";

// AI1 panel on the review screen (plan T15). One call per press; the button is disabled while it runs (E17).
// AI's draft is shown next to the template text with the facts each sentence cites. Nothing changes
// until the person presses "Use this draft", and the update still needs approving after that (D6).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { DonorUpdateStatus } from "@/generated/prisma/enums";
import type { NarrativeResult } from "@/lib/ai/narrative";
import { IconSparkles } from "@/components/ui/icons";

type Props = { id: string; version: number; status: DonorUpdateStatus; enabled: boolean; dirty: boolean };

export function AiPanel({ id, version, status, enabled, dirty }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<"draft" | "use" | null>(null);
  const [result, setResult] = useState<NarrativeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!enabled) {
    return (
      <section className="rounded-xl border border-dashed bg-white p-4 text-sm text-muted-foreground" aria-label="AI drafting">
        AI drafting is switched off. The template draft is used.
      </section>
    );
  }

  async function post(url: string, payload: object) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  async function draft() {
    setBusy("draft");
    setError(null);
    if (result?.status === "SUCCESS") void post(`/api/donor-updates/${id}/ai-draft/discard`, { runId: result.runId }); // replaced by a new one
    setResult(null);
    try {
      const r = await post(`/api/donor-updates/${id}/ai-draft`, { version });
      if (!r.ok) setError(r.data.error ?? "Something went wrong.");
      else setResult(r.data as NarrativeResult);
    } catch {
      setError("No connection. The update text is unchanged.");
    } finally {
      setBusy(null);
    }
  }

  async function use() {
    if (!result) return;
    setBusy("use");
    setError(null);
    try {
      const r = await post(`/api/donor-updates/${id}/ai-draft/use`, { version, runId: result.runId });
      if (!r.ok) {
        setError(r.data.error ?? "Something went wrong.");
        return;
      }
      sessionStorage.setItem(`donor-update-flash-${id}`, "AI's draft is now the update text. Read it through, then approve it.");
      router.refresh();
    } catch {
      setError("No connection. Try again.");
    } finally {
      setBusy(null);
    }
  }

  function discard() {
    if (result?.status === "SUCCESS") void post(`/api/donor-updates/${id}/ai-draft/discard`, { runId: result.runId });
    setResult(null);
  }

  const facts = new Map((result?.facts ?? []).map((f) => [f.id, f.text]));
  const tone = result?.status === "SUCCESS" ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-950";

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200/70 bg-white shadow-card p-4" aria-label="AI drafting">
      <div>
        <h2 className="flex items-center gap-2 font-semibold"><IconSparkles size={18} className="text-violet-600" />Draft the wording with AI</h2>
        <p className="text-xs text-muted-foreground">
          AI rewrites the update as a narrative using only the recorded entries. Each sentence must cite its facts, and any
          number or date not in those facts is rejected. You still review and approve it.
        </p>
      </div>

      <Button variant="outline" className="w-full" disabled={busy !== null || dirty} onClick={draft}>
        {busy === "draft" ? "AI is drafting… (up to 20 s)" : dirty ? "Save your edits first" : result ? "Ask AI again" : "Draft with AI"}
      </Button>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      {result && (
        <div className="space-y-3">
          <p role="status" className={`rounded-lg p-3 text-sm ${tone}`}>
            {result.message}
          </p>

          {result.sentences.length > 0 && (
            <ol className="space-y-2 text-sm">
              {result.sentences.map((s, i) => (
                <li key={i} className={`rounded-lg border p-2 ${s.problems.length ? "border-red-300 bg-red-50" : ""}`}>
                  <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{s.section}</p>
                  <p>{s.text}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Cites:{" "}
                    {s.factIds.map((fid) => (
                      <abbr key={fid} title={facts.get(fid) ?? "Unknown fact"} className="mr-1 rounded bg-slate-100 px-1 no-underline">
                        {fid}
                      </abbr>
                    ))}
                  </p>
                  {s.problems.map((p) => (
                    <p key={p} className="mt-1 text-xs font-medium text-red-800">
                      ✗ {p}
                    </p>
                  ))}
                </li>
              ))}
            </ol>
          )}

          <details className="text-xs">
            <summary className="cursor-pointer text-muted-foreground">Facts sent to AI ({result.facts.length})</summary>
            <ul className="mt-2 space-y-1">
              {result.facts.map((f) => (
                <li key={f.id}>
                  <span className="font-mono font-medium">{f.id}</span> {f.text}
                </li>
              ))}
            </ul>
          </details>

          {result.status === "SUCCESS" && (
            <div className="flex gap-2">
              <Button className="flex-1" disabled={busy !== null} onClick={use}>
                {busy === "use" ? "Using…" : "Use this draft"}
              </Button>
              <Button variant="outline" disabled={busy !== null} onClick={discard}>
                Discard
              </Button>
            </div>
          )}
          {result.status === "SUCCESS" && status === "APPROVED" && (
            <p className="text-xs text-muted-foreground">Using it returns this update to Draft, so it needs approving again.</p>
          )}
        </div>
      )}
    </section>
  );
}
