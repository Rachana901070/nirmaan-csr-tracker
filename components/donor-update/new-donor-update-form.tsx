"use client";

// "New donor update": pick a donor and a reporting period, then generate a template draft (T10).
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { donorUpdateCreateSchema, fieldErrorsOf, type FieldErrors } from "@/lib/validation";
import { IconFileText } from "@/components/ui/icons";

type DonorOption = { id: string; name: string; projectCount: number; suggestedStart: string };

export function NewDonorUpdateForm({ donors, today }: { donors: DonorOption[]; today: string }) {
  const router = useRouter();
  const [donorId, setDonorId] = useState("");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState(today);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function pickDonor(id: string) {
    setDonorId(id);
    setErrors({});
    setFormError(null);
    const d = donors.find((x) => x.id === id);
    if (d) setPeriodStart(d.suggestedStart); // day after the last sent update, or 3 months back
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const payload = { donorId, periodStart, periodEnd };
    const check = donorUpdateCreateSchema.safeParse(payload);
    if (!check.success) return setErrors(fieldErrorsOf(check.error).fieldErrors);
    setErrors({});
    setFormError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/donor-updates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrors(data.fieldErrors ?? {});
        setFormError(data.fieldErrors ? null : (data.error ?? "Could not create the draft."));
        return setBusy(false);
      }
      router.push(`/partnerships/donor-updates/${data.donorUpdate.id}`);
    } catch {
      setFormError("No connection. Try again.");
      setBusy(false);
    }
  }

  const input = "mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm shadow-sm outline-none transition-colors focus:border-brand";
  const err = (k: string) => (errors[k]?.[0] ? <p className="mt-1 text-sm text-red-700">{errors[k]![0]}</p> : null);

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3 rounded-2xl border border-slate-200/70 bg-white shadow-card p-4">
      <h2 className="flex items-center gap-2 font-semibold"><IconFileText size={18} className="text-brand" />New donor update</h2>
      <label className="block text-xs font-medium text-slate-600">
        Donor
        <select className={input} value={donorId} onChange={(e) => pickDonor(e.target.value)}>
          <option value="">Choose a donor…</option>
          {donors.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.projectCount} project{d.projectCount === 1 ? "" : "s"})
            </option>
          ))}
        </select>
        {err("donorId")}
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs font-medium text-slate-600">
          Period from
          <input type="date" className={input} value={periodStart} onChange={(e) => { setPeriodStart(e.target.value); setErrors({}); }} />
          {err("periodStart")}
        </label>
        <label className="block text-xs font-medium text-slate-600">
          to
          <input type="date" className={input} value={periodEnd} onChange={(e) => { setPeriodEnd(e.target.value); setErrors({}); }} />
          {err("periodEnd")}
        </label>
      </div>
      {formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}
      {donors.length === 0 && (
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          No donors yet. Add one with <strong>Add donor</strong> on the{" "}
          <Link href="/partnerships/projects" className="font-medium text-brand-strong underline underline-offset-4">Projects</Link> page first.
        </p>
      )}
      <Button type="submit" className="w-full" disabled={busy || donors.length === 0}>
        {busy ? "Creating draft…" : "Create draft from the record"}
      </Button>
      <p className="text-xs text-muted-foreground">
        The draft is filled from the latest recorded status of this donor&apos;s projects only. You review and approve it next.
      </p>
    </form>
  );
}
