"use client";
// One confirmation pattern for every Delete, Archive, Unlink and Discard (R1 to R4).
// An in-page panel (no browser pop-up, works at 360 px) that names the record, lists what happens,
// and needs a second tap. The server makes the real check; its message is shown if it refuses.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { sendJson } from "@/lib/send-json";

type Props = {
  label: string;
  question: string;
  consequences: string[];
  confirmLabel: string;
  url: string;
  method: "DELETE" | "PATCH";
  payload?: unknown;
  doneHref?: string;
  tone?: "danger" | "neutral";
};

export function ConfirmAction({ label, question, consequences, confirmLabel, url, method, payload, doneHref, tone = "danger" }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const danger = tone === "danger";

  async function confirm() {
    setBusy(true);
    setError("");
    const { ok, data } = await sendJson(url, method, payload);
    setBusy(false);
    if (!ok) return setError(data.error ?? "That didn't work. Nothing was changed.");
    setOpen(false);
    if (doneHref) router.push(doneHref);
    router.refresh();
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`py-1 text-sm underline underline-offset-4 ${danger ? "text-red-700" : ""}`}
      >
        {label}
      </button>
    );
  }
  return (
    <div role="alertdialog" aria-label={question} className={`w-full space-y-2 rounded-lg border p-3 text-sm ${danger ? "border-red-300 bg-red-50" : "border-amber-300 bg-amber-50"}`}>
      <p className="font-medium break-words">{question}</p>
      <ul className="list-disc space-y-1 pl-5">
        {consequences.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      {error && <p role="alert" className="rounded-md bg-white p-2 text-red-800">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" onClick={confirm} disabled={busy} className={danger ? "bg-red-700 text-white hover:bg-red-800" : ""}>
          {busy ? "Working…" : confirmLabel}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => { setOpen(false); setError(""); }} disabled={busy}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
