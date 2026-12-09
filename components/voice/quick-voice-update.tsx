"use client";

// Quick voice update (E3) on My milestones. Say the project, the milestone and what happened; the server turns it
// into English and finds the project and milestone without an LLM. The person always confirms (or picks by hand),
// then lands on the usual update form with the note, where the AI suggestion runs once and they review and save.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { IconCheckCircle, IconMic, IconPencil } from "@/components/ui/icons";
import type { MatchOutcome, MilestoneRef, ProjectRef } from "@/lib/voice/match";
import { VoiceRecorder, type VoiceReply } from "./voice-recorder";
import { ManualPicker, type PickerGroup } from "./manual-picker";
import { carryNote } from "./carry-note";

type Result = { text: string; outcome: MatchOutcome | null; message: string };
const GATE_KINDS = new Set(["silence", "unclear", "too_short", "no_progress"]);

export function QuickVoiceUpdate({ maxSeconds, groups, variant = "card" }: { maxSeconds: number; groups: PickerGroup[]; /** dialog: inside the Quick voice update window (portal refinements, section 7), without its own card. */ variant?: "card" | "dialog" }) {
  const router = useRouter();
  const [result, setResult] = useState<Result | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [byHand, setByHand] = useState(false);
  const [pickedProject, setPickedProject] = useState("");
  const [pickedMilestone, setPickedMilestone] = useState("");
  const [recordAgain, setRecordAgain] = useState(0);

  function reset() {
    setResult(null);
    setEditing(false);
    setError(null);
    setByHand(false);
    setPickedProject("");
    setPickedMilestone("");
  }

  function show(r: { text: string; outcome: MatchOutcome | null; message: string }) {
    setResult(r);
    setEditing(false);
    setError(null);
    setPickedProject("");
    setPickedMilestone("");
    setByHand(false);
  }

  async function checkAgain() {
    const text = draft.trim();
    if (!text || checking) return;
    setChecking(true);
    setError(null);
    try {
      const res = await fetch("/api/voice/match", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) setError(json.error ?? "Something went wrong. Please try again.");
      else show({ text: json.text, outcome: json.outcome, message: json.message });
    } catch {
      setError("No connection. Check your signal and try again.");
    } finally {
      setChecking(false);
    }
  }

  function go(milestoneId: string) {
    const o = result?.outcome;
    // Only a note that passed the checks is carried; otherwise the form opens empty and the person types.
    if (result?.text && o && !GATE_KINDS.has(o.kind)) carryNote(milestoneId, result.text);
    router.push(`/ops/milestones/${milestoneId}?from=voice`);
  }

  const o = result?.outcome ?? null;
  const confirmedProject: ProjectRef | null = o && (o.kind === "matched" || o.kind === "ambiguous_milestone" || o.kind === "no_milestone") ? o.project : null;
  const onlyProject = o && "onlyProject" in o ? o.onlyProject : false;
  const projectForMilestones = confirmedProject?.id ?? pickedProject;
  const chosen = o?.kind === "matched" && !byHand ? o.milestone.id : pickedMilestone;

  if (!result && variant === "dialog") {
    return (
      <div className="space-y-4">
        <p className="text-body text-slate-700">Say the project, the milestone and what happened. Recording starts when you press Record.</p>
        <VoiceRecorder
          key={recordAgain}
          endpoint="/api/voice/match"
          maxSeconds={maxSeconds}
          idleLabel="Record"
          prominent
          processingLabel="Listening to your note and finding the milestone…"
          onReply={(r: VoiceReply) => show({ text: r.text, outcome: r.outcome as MatchOutcome, message: String(r.message ?? "") })}
          onRejectedText={(t) => {
            setResult({ text: t, outcome: null, message: "" });
            setDraft(t);
            setEditing(true);
          }}
        />
        <p className="text-meta text-slate-500">Nothing is saved until you check the update form and press Save.</p>
      </div>
    );
  }

  if (!result) {
    return (
      <section aria-labelledby="quick-voice" className="rounded-2xl border border-slate-200/70 bg-white px-4 py-3 shadow-card">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 id="quick-voice" className="flex items-center gap-2 text-sm font-semibold">
              <IconMic size={16} className="text-brand" /> Quick voice update
            </h2>
            <p className="text-xs text-muted-foreground">Say the project, the milestone and what happened.</p>
          </div>
          <VoiceRecorder
            key={recordAgain}
            endpoint="/api/voice/match"
            maxSeconds={maxSeconds}
            idleLabel="Record"
            processingLabel="Listening to your note and finding the milestone…"
            onReply={(r: VoiceReply) => show({ text: r.text, outcome: r.outcome as MatchOutcome, message: String(r.message ?? "") })}
            onRejectedText={(t) => {
              setResult({ text: t, outcome: null, message: "" });
              setDraft(t);
              setEditing(true);
            }}
          />
        </div>
      </section>
    );
  }

  const radio = "size-4 accent-[var(--color-brand,#0f766e)]";

  return (
    <section aria-labelledby="quick-voice" className={variant === "dialog" ? "space-y-3" : "space-y-3 rounded-2xl border border-slate-200/70 bg-white px-4 py-3 shadow-card"}>
      <h2 id="quick-voice" className="flex items-center gap-2 text-sm font-semibold">
        <IconMic size={16} className="text-brand" /> We heard
      </h2>

      {editing ? (
        <div className="space-y-2">
          <label htmlFor="voice-text" className="sr-only">Your note, in English</label>
          <textarea id="voice-text" rows={3} maxLength={1000} value={draft} onChange={(e) => setDraft(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm shadow-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15" />
          {!o && <p className="text-xs text-amber-900">Add what has happened (finished, started, delayed, numbers), then check again.</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={checking || !draft.trim()} onClick={() => void checkAgain()}>
              {checking ? "Checking…" : "Check again"}
            </Button>
            {o && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2">
          <blockquote className="min-w-0 flex-1 text-sm italic text-slate-800">&ldquo;{result.text}&rdquo;</blockquote>
          <Button type="button" size="sm" variant="ghost" onClick={() => { setDraft(result.text); setEditing(true); }}>
            <IconPencil size={14} /> Edit
          </Button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}

      {o && !editing && (
        <div className="space-y-3 border-t border-slate-100 pt-3 text-sm" aria-live="polite">
          {result.message && o.kind !== "matched" && <p className={GATE_KINDS.has(o.kind) || o.kind === "no_project" || o.kind === "ineligible_project" ? "text-amber-900" : "font-medium"}>{result.message}</p>}

          {confirmedProject && (
            <Row label="Project">
              {confirmedProject.name}
              {onlyProject && <span className="text-muted-foreground"> (your only project)</span>}
              <Matched />
            </Row>
          )}

          {o.kind === "matched" && !byHand && (
            <Row label="Milestone">
              {o.milestone.title}
              {o.milestone.lastStatus && <span className="text-muted-foreground"> · {o.milestone.lastStatus}</span>}
              <Matched />
            </Row>
          )}

          {o.kind === "ambiguous_project" && (
            <fieldset className="space-y-1.5">
              <legend className="sr-only">Project</legend>
              {o.projects.map((p) => (
                <label key={p.id} className="flex items-center gap-2">
                  <input type="radio" name="voice-project" className={radio} checked={pickedProject === p.id} onChange={() => { setPickedProject(p.id); setPickedMilestone(""); }} />
                  {p.name} <span className="text-muted-foreground">· {p.location}</span>
                </label>
              ))}
            </fieldset>
          )}

          {o.kind === "ambiguous_milestone" && !byHand && (
            <fieldset className="space-y-1.5">
              <legend className="mb-1 font-medium">Which milestone?</legend>
              {o.milestones.map((m: MilestoneRef) => (
                <label key={m.id} className="flex items-center gap-2">
                  <input type="radio" name="voice-milestone" className={radio} checked={pickedMilestone === m.id} onChange={() => setPickedMilestone(m.id)} />
                  {m.title}
                  {m.lastStatus && <span className="text-muted-foreground">· {m.lastStatus}</span>}
                </label>
              ))}
            </fieldset>
          )}

          {(byHand || o.kind === "no_milestone" || (o.kind === "ambiguous_project" && pickedProject)) && (
            <ManualPicker groups={groups} value={pickedMilestone} onChange={setPickedMilestone} projectId={byHand ? undefined : projectForMilestones || undefined} />
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <Button type="button" size="sm" disabled={!chosen} onClick={() => chosen && go(chosen)}>
              Continue to the update form
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => { reset(); setRecordAgain((n) => n + 1); }}>
              <IconMic size={14} /> Record again
            </Button>
            {!byHand && (
              <Button type="button" size="sm" variant="ghost" onClick={() => { setByHand(true); setPickedMilestone(""); }}>
                Choose by hand
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">Nothing is saved until you check the form and press Save.</p>
        </div>
      )}
      {!o && !editing && (
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => { reset(); setRecordAgain((n) => n + 1); }}>
            Record again
          </Button>
        </div>
      )}
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-baseline gap-2">
      <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      <span className="min-w-0">{children}</span>
    </div>
  );
}

function Matched() {
  return (
    <span className="ml-2 inline-flex items-center gap-1 text-xs font-medium text-emerald-800">
      <IconCheckCircle size={13} /> matched
    </span>
  );
}
