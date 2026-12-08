"use client";
// One linked donor on a project card: change its reporting rhythm, or unlink it (R3).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { sendJson } from "@/lib/send-json";
import { ConfirmAction } from "@/components/removal/confirm-action";
import { FormMessage, inputClass } from "./fields";

type Props = { projectId: string; projectName: string; donorId: string; donorName: string; reportingFrequency: string; nextUpdateDue: string };

export function DonorLinkRow(p: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [freq, setFreq] = useState(p.reportingFrequency);
  const [due, setDue] = useState(p.nextUpdateDue);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { ok, data } = await sendJson(`/api/projects/${p.projectId}/donors/${p.donorId}`, "PATCH", { reportingFrequency: freq, nextUpdateDue: due });
    setBusy(false);
    if (!ok) return setMsg({ kind: "error", text: data.error ?? "Could not save." });
    setMsg(null);
    setEditing(false);
    router.refresh();
  }

  return (
    <li className="space-y-1 rounded-lg border p-2">
      <p className="text-sm font-medium break-words">{p.donorName}</p>
      <p className="text-xs text-muted-foreground">
        {p.reportingFrequency === "MONTHLY" ? "Monthly" : "Quarterly"} · next update due {p.nextUpdateDue || "not set"}
      </p>
      {editing ? (
        <form onSubmit={save} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label className="block text-xs">
            Reports
            <select className={inputClass} value={freq} onChange={(e) => setFreq(e.target.value)}>
              <option value="MONTHLY">Monthly</option>
              <option value="QUARTERLY">Quarterly</option>
            </select>
          </label>
          <label className="block text-xs">
            Next update due
            <input type="date" className={inputClass} value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
          {msg && <FormMessage kind={msg.kind} text={msg.text} />}
        </form>
      ) : (
        <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
          <button type="button" onClick={() => setEditing(true)} className="py-1 text-sm underline underline-offset-4">Edit</button>
          <ConfirmAction
            label="Unlink"
            question={`Unlink ${p.donorName} from "${p.projectName}"?`}
            consequences={[
              "New donor updates for this donor will no longer include this project.",
              "Donor updates already sent keep their text and sources.",
              "Not allowed while an unsent donor update for this donor includes the project.",
            ]}
            confirmLabel="Unlink donor"
            url={`/api/projects/${p.projectId}/donors/${p.donorId}`}
            method="DELETE"
          />
        </div>
      )}
    </li>
  );
}
