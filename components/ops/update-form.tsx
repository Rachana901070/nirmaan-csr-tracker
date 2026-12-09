"use client";

// Progress update form (plan T8, W1): status buttons, short note, optional activities,
// expected date when Delayed. Checked in the browser with the same Zod rules the API uses.
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { progressUpdateSchema, fieldErrorsOf, STATUS_LABELS, type FieldErrors } from "@/lib/validation";
import { MilestoneStatus } from "@/generated/prisma/enums";
import { newRequestId } from "@/lib/request-id";
import { PhotoPicker, uploadPhotos, type PickedPhoto } from "@/components/evidence/photo-picker";
import type { SuggestResult } from "@/lib/ai/suggest";
import { VoiceRecorder } from "@/components/voice/voice-recorder";
import { takeCarriedNote } from "@/components/voice/carry-note";

const STATUS_ORDER: MilestoneStatus[] = ["NOT_STARTED", "ON_TRACK", "AT_RISK", "DELAYED", "COMPLETED"];

const SELECTED: Record<MilestoneStatus, string> = {
  NOT_STARTED: "border-slate-500 bg-slate-100 text-slate-900",
  ON_TRACK: "border-emerald-600 bg-emerald-50 text-emerald-900",
  AT_RISK: "border-amber-500 bg-amber-50 text-amber-950",
  DELAYED: "border-red-600 bg-red-50 text-red-900",
  COMPLETED: "border-sky-600 bg-sky-50 text-sky-900",
};

type Props = {
  milestoneId: string;
  milestoneTitle: string;
  currentStatus: MilestoneStatus | null;
  /** The latest entry, if any, so it can be corrected (S1, E2). */
  latestEntryId: string | null;
  /** AI2 switch (config.ai.enabled). Off -> no quick-note box; the form is exactly as in W1. */
  aiEnabled?: boolean;
  /** E2 switch (config.voice.enabled): the microphone in the quick-note box. */
  voiceEnabled?: boolean;
  voiceMaxSeconds?: number;
};

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base shadow-sm outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/15";

export function UpdateForm({ milestoneId, milestoneTitle, currentStatus, latestEntryId, aiEnabled = false, voiceEnabled = false, voiceMaxSeconds = 60 }: Props) {
  const router = useRouter();
  // One ID per form; reused if the user retries after an error, so a retry can never save twice (E1).
  const [requestId] = useState(newRequestId);
  const [status, setStatus] = useState<MilestoneStatus | null>(currentStatus);
  const [note, setNote] = useState("");
  const [activitiesDone, setActivitiesDone] = useState("");
  const [expectedCompletionDate, setExpectedCompletionDate] = useState("");
  const [isCorrection, setIsCorrection] = useState(false);
  const [correctionReason, setCorrectionReason] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Task 19e: optional photos, uploaded after the update itself is saved.
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [consent, setConsent] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [savedUpdateId, setSavedUpdateId] = useState<string | null>(null);
  // AI2 state: the quick note, the suggestion that was filled in, and its run-log id.
  const [quickNote, setQuickNote] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const [ai, setAi] = useState<SuggestResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const suggested = ai?.status === "SUCCESS" ? ai.suggestion : null;
  // E2: where the quick note came from, so a voice note carries a "check names and numbers" reminder.
  const [fromVoice, setFromVoice] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const quickNoteRef = useRef<HTMLTextAreaElement>(null);

  async function suggest(text: string = quickNote) {
    if (suggesting || !text.trim()) return;
    setSuggesting(true);
    setAiError(null);
    if (suggested && ai) void fetch(`/api/milestones/${milestoneId}/suggest/discard`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ runId: ai.runId }) });
    try {
      const res = await fetch(`/api/milestones/${milestoneId}/suggest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quickNote: text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAiError(data.error ?? "Could not get suggestions. Fill in the form as usual.");
        setAi(null);
        return;
      }
      const result = data as SuggestResult;
      setAi(result);
      if (result.status === "SUCCESS" && result.suggestion) {
        setStatus(result.suggestion.status);
        setNote(result.suggestion.note);
        setActivitiesDone(result.suggestion.activitiesDone ?? "");
        setExpectedCompletionDate(result.suggestion.expectedCompletionDate ?? "");
        setErrors({});
      }
    } catch {
      setAiError("No connection. Fill in the form as usual.");
    } finally {
      setSuggesting(false);
    }
  }

  // E3 hand-off: a note confirmed on My milestones arrives in this browser's session storage (never the URL).
  // It fills the quick note and runs the suggestion once (V9). Nothing is saved until the person presses Save.
  useEffect(() => {
    if (!aiEnabled) return;
    // Deferred one tick so React's development double-run can't use the note twice; it is removed once read.
    const t = setTimeout(() => {
      const text = takeCarriedNote(milestoneId);
      if (!text) return;
      setQuickNote(text);
      setFromVoice(true);
      void suggest(text);
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [milestoneId, aiEnabled]);

  const onVoiceBusy = useCallback((b: boolean) => setVoiceBusy(b), []);

  function clearSuggestion() {
    if (ai) void fetch(`/api/milestones/${milestoneId}/suggest/discard`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ runId: ai.runId }) });
    setAi(null);
    setStatus(currentStatus);
    setNote("");
    setActivitiesDone("");
    setExpectedCompletionDate("");
  }

  /** "Suggested" tag while a field still holds the AI value; it disappears once the person changes it. */
  const tag = (isSame: boolean) =>
    suggested && isSame ? (
      <span className="ml-2 rounded bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-900">Suggested</span>
    ) : null;

  const showDate = status === "DELAYED" || status === "AT_RISK";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setFormError(null);

    const payload = {
      requestId,
      status: status ?? undefined,
      note,
      activitiesDone,
      expectedCompletionDate: showDate ? expectedCompletionDate : "",
      ...(isCorrection && latestEntryId ? { correctsId: latestEntryId, correctionReason } : {}),
      ...(suggested && ai ? { aiRunId: ai.runId } : {}),
    };

    const check = progressUpdateSchema.safeParse(payload);
    if (!check.success) {
      setErrors(fieldErrorsOf(check.error).fieldErrors);
      return;
    }
    setErrors({});
    setPhotoError(null);
    if (photos.length > 0) {
      if (photos.some((p) => p.caption.trim().length < 3)) return setPhotoError("Add a short caption to each photo.");
      if (!consent) return setPhotoError("Tick the consent box, or remove the photos.");
    }
    setSaving(true);
    // The update is already saved and only photos failed: retry just the photos.
    if (savedUpdateId) return finishPhotos(savedUpdateId);
    try {
      const res = await fetch(`/api/milestones/${milestoneId}/updates`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrors(data.fieldErrors ?? {});
        setFormError(data.error ?? "Could not save. Check your connection and try again.");
        setSaving(false); // keep everything typed (E19)
        return;
      }
      if (photos.length > 0) {
        setSavedUpdateId(data.update.id);
        return finishPhotos(data.update.id);
      }
      router.push(`/ops?saved=${milestoneId}`);
      router.refresh();
    } catch {
      setFormError("No connection. Your update is still here; tap Save again when you have signal.");
      setSaving(false);
    }
  }

  async function finishPhotos(updateId: string) {
    const problem = await uploadPhotos(updateId, photos, (key) =>
      setPhotos((all) => all.map((p) => (p.key === key ? { ...p, uploaded: true } : p))),
    );
    if (problem) {
      setPhotoError(`${problem} Your update is saved. Tap "Upload photos" to try again, or remove the photo.`);
      setSaving(false);
      return;
    }
    router.push(`/ops?saved=${milestoneId}`);
    router.refresh();
  }

  const fieldError = (name: string) =>
    errors[name]?.[0] ? (
      <p id={`${name}-error`} className="mt-1 text-sm text-red-700">
        {errors[name]![0]}
      </p>
    ) : null;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6" aria-label={`Update ${milestoneTitle}`}>
      {aiEnabled && (
        <section aria-label="Quick note" className="space-y-2 rounded-xl border border-violet-200 bg-violet-50/50 p-3">
          <label htmlFor="quickNote" className="block text-sm font-semibold">
            In a hurry? {voiceEnabled ? "Type or say" : "Type"} a quick note <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          {voiceEnabled && (
            <VoiceRecorder
              endpoint="/api/voice/transcribe"
              fields={{ milestoneId }}
              maxSeconds={voiceMaxSeconds}
              idleLabel="Record voice note"
              hint="Telugu, Hindi, Kannada, Tamil, Marathi or English. Avoid beneficiaries' names."
              onReply={(r) => {
                setQuickNote(r.text);
                setFromVoice(true);
              }}
              onRejectedText={(t) => {
                setQuickNote(t);
                setFromVoice(true);
              }}
              onTypeInstead={() => quickNoteRef.current?.focus()}
              onBusyChange={onVoiceBusy}
            />
          )}
          <textarea
            id="quickNote"
            ref={quickNoteRef}
            rows={fromVoice ? 3 : 2}
            maxLength={1000}
            value={quickNote}
            onChange={(e) => setQuickNote(e.target.value)}
            placeholder="e.g. cement late again, 2 of 5 blocks done, should finish by 30 dec"
            className={inputClass}
            aria-describedby={fromVoice ? "quickNote-voice" : undefined}
          />
          {fromVoice && quickNote.trim() && (
            <p id="quickNote-voice" className="text-xs text-muted-foreground">
              From your voice note, in English. Check names and numbers, and edit anything that&apos;s wrong, before continuing.
            </p>
          )}
          <Button type="button" variant="outline" className="w-full" disabled={suggesting || voiceBusy || !quickNote.trim()} onClick={() => void suggest()}>
            {suggesting ? "AI is suggesting… (up to 20 s)" : suggested ? "Suggest again" : "Fill the form from my note (AI)"}
          </Button>
          {aiError && <p role="alert" className="text-sm text-red-800">{aiError}</p>}
          {ai && (
            <div role="status" className={`rounded-lg p-2 text-sm ${suggested ? "bg-white text-violet-950" : "bg-amber-50 text-amber-950"}`}>
              <p>{ai.message}</p>
              {[...ai.problems, ...ai.adjustments].map((p) => (
                <p key={p} className="mt-1 text-xs">
                  • {p}
                </p>
              ))}
              {suggested && (
                <button type="button" onClick={clearSuggestion} className="mt-1 text-xs underline underline-offset-4">
                  Clear suggestions
                </button>
              )}
            </div>
          )}
        </section>
      )}

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Status{tag(status === suggested?.status)}</legend>
        <div role="radiogroup" className="grid grid-cols-2 gap-2">
          {STATUS_ORDER.map((s) => {
            const selected = status === s;
            return (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setStatus(s)}
                className={`min-h-12 rounded-lg border-2 px-3 py-2 text-sm font-medium transition ${
                  s === "COMPLETED" ? "col-span-2" : ""
                } ${selected ? SELECTED[s] : "border-slate-200 bg-white text-slate-700"}`}
              >
                {selected ? "✓ " : ""}
                {STATUS_LABELS[s]}
              </button>
            );
          })}
        </div>
        {fieldError("status")}
      </fieldset>

      {showDate && (
        <div>
          <label htmlFor="expectedCompletionDate" className="mb-1 block text-sm font-semibold">
            Expected completion date{status === "DELAYED" ? "" : " (optional)"}
            {tag(!!expectedCompletionDate && expectedCompletionDate === (suggested?.expectedCompletionDate ?? ""))}
          </label>
          <input
            id="expectedCompletionDate"
            type="date"
            value={expectedCompletionDate}
            onChange={(e) => setExpectedCompletionDate(e.target.value)}
            aria-invalid={!!errors.expectedCompletionDate}
            aria-describedby={errors.expectedCompletionDate ? "expectedCompletionDate-error" : undefined}
            className={inputClass}
          />
          {fieldError("expectedCompletionDate")}
        </div>
      )}

      <div>
        <label htmlFor="note" className="mb-1 block text-sm font-semibold">
          What changed?{tag(note === suggested?.note)}
        </label>
        <textarea
          id="note"
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Cement delivery delayed by a week; 2 of 5 blocks done."
          aria-invalid={!!errors.note}
          aria-describedby="note-hint"
          className={inputClass}
        />
        <p id="note-hint" className="mt-1 text-xs text-muted-foreground">
          Please don&apos;t include beneficiaries&apos; names or personal details.
        </p>
        {fieldError("note")}
      </div>

      <div>
        <label htmlFor="activitiesDone" className="mb-1 block text-sm font-semibold">
          Activities done <span className="font-normal text-muted-foreground">(optional)</span>
          {tag(!!activitiesDone && activitiesDone === (suggested?.activitiesDone ?? ""))}
        </label>
        <textarea
          id="activitiesDone"
          rows={2}
          value={activitiesDone}
          onChange={(e) => setActivitiesDone(e.target.value)}
          placeholder="e.g. Site visit, contractor meeting"
          className={inputClass}
        />
        {fieldError("activitiesDone")}
      </div>

      {latestEntryId && (
        <div className="rounded-lg border border-slate-200 p-3">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={isCorrection}
              onChange={(e) => setIsCorrection(e.target.checked)}
              className="mt-0.5 size-4"
            />
            <span>This corrects the last entry (it stays in the history)</span>
          </label>
          {isCorrection && (
            <div className="mt-3">
              <label htmlFor="correctionReason" className="mb-1 block text-sm font-semibold">
                Why is it being corrected?
              </label>
              <input
                id="correctionReason"
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                className={inputClass}
              />
              {fieldError("correctionReason")}
            </div>
          )}
        </div>
      )}

      <PhotoPicker
        photos={photos}
        onChange={(next) => { setPhotos(next); setPhotoError(null); }}
        consent={consent}
        onConsent={(v) => { setConsent(v); setPhotoError(null); }}
        error={photoError}
        disabled={saving}
      />

      {formError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {formError}
        </p>
      )}

      <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={saving}>
        {saving ? (photos.length ? "Saving and uploading photos…" : "Saving…") : savedUpdateId ? "Upload photos" : "Save update"}
      </Button>
    </form>
  );
}
