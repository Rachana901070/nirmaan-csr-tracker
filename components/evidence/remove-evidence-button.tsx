"use client";
// Two-step remove (no browser dialog): first tap asks, second tap removes. Used when consent is withdrawn
// or the wrong photo was attached. The removal is kept in the audit trail.
import { useState } from "react";
import { useRouter } from "next/navigation";

export function RemoveEvidenceButton({ id, caption }: { id: string; caption: string }) {
  const router = useRouter();
  const [stage, setStage] = useState<"idle" | "confirm" | "busy">("idle");
  const [error, setError] = useState<string | null>(null);
  async function remove() {
    setStage("busy");
    const res = await fetch(`/api/evidence/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) {
      setError("Couldn't remove it. Try again.");
      setStage("confirm");
      return;
    }
    router.refresh();
  }
  return (
    <div className="text-[11px]">
      {stage === "idle" ? (
        <button type="button" onClick={() => setStage("confirm")} className="font-medium text-red-700 hover:underline" aria-label={`Remove photo: ${caption}`}>
          Remove
        </button>
      ) : (
        <span className="flex flex-wrap gap-x-2">
          <button type="button" onClick={remove} disabled={stage === "busy"} className="font-semibold text-red-700 hover:underline">
            {stage === "busy" ? "Removing…" : "Yes, remove"}
          </button>
          <button type="button" onClick={() => setStage("idle")} className="text-slate-600 hover:underline">Keep</button>
        </span>
      )}
      {error && <span role="alert" className="block text-red-700">{error}</span>}
    </div>
  );
}
