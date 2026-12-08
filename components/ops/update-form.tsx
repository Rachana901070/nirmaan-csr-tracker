"use client";

// Progress update form (plan T8, W1): status buttons, short note, optional activities,
// expected date when Delayed. Checked in the browser with the same Zod rules the API uses.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { progressUpdateSchema, fieldErrorsOf, STATUS_LABELS, type FieldErrors } from "@/lib/validation";
import { MilestoneStatus } from "@/generated/prisma/enums";
import { newRequestId } from "@/lib/request-id";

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
};

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10";

export function UpdateForm({ milestoneId, milestoneTitle, currentStatus, latestEntryId }: Props) {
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
    };

    const check = progressUpdateSchema.safeParse(payload);
    if (!check.success) {
      setErrors(fieldErrorsOf(check.error).fieldErrors);
      return;
    }
    setErrors({});
    setSaving(true);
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
      router.push(`/ops?saved=${milestoneId}`);
      router.refresh();
    } catch {
      setFormError("No connection. Your update is still here; tap Save again when you have signal.");
      setSaving(false);
    }
  }

  const fieldError = (name: string) =>
    errors[name]?.[0] ? (
      <p id={`${name}-error`} className="mt-1 text-sm text-red-700">
        {errors[name]![0]}
      </p>
    ) : null;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6" aria-label={`Update ${milestoneTitle}`}>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Status</legend>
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
          What changed?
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

      {formError && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {formError}
        </p>
      )}

      <Button type="submit" size="lg" className="h-12 w-full text-base" disabled={saving}>
        {saving ? "Saving…" : "Save update"}
      </Button>
    </form>
  );
}