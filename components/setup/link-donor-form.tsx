"use client";

// Partnerships: link a donor to a project with its reporting rhythm (A4, A14).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { FieldErrors } from "@/lib/validation";
import { sendJson } from "@/lib/send-json";
import { FieldError, FormMessage, inputClass } from "./fields";

/** `inCollapsible`: the form sits inside a "Link to a donor" section that already names it, so no heading or divider. */
export function LinkDonorForm({ projectId, donors, inCollapsible = false }: { projectId: string; donors: { id: string; name: string }[]; inCollapsible?: boolean }) {
  const router = useRouter();
  const [donorId, setDonorId] = useState("");
  const [reportingFrequency, setFrequency] = useState("QUARTERLY");
  const [nextUpdateDue, setNextDue] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!donorId) return setErrors({ donorId: ["Choose a donor."] });
    setBusy(true);
    const { ok, data } = await sendJson(`/api/projects/${projectId}/donors`, "POST", { donorId, reportingFrequency, nextUpdateDue });
    setBusy(false);
    if (!ok) {
      setErrors(data.fieldErrors ?? {});
      if (!data.fieldErrors) setMsg({ kind: "error", text: data.error ?? "Could not link the donor." });
      return;
    }
    setErrors({});
    setDonorId("");
    setNextDue("");
    setMsg({ kind: "ok", text: "Donor linked." });
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className={inCollapsible ? "space-y-2" : "space-y-2 border-t pt-3"}>
      {!inCollapsible && <p className="text-xs font-semibold">Link a donor</p>}
      {donors.length === 0 && <p className="text-xs text-slate-500">Every donor is already linked to this project. Add a new donor with Add donor above.</p>}
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="block text-xs">
          Donor
          <select className={inputClass} value={donorId} onChange={(e) => { setDonorId(e.target.value); setErrors({}); }}>
            <option value="">Choose…</option>
            {donors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-xs">
          Reports
          <select className={inputClass} value={reportingFrequency} onChange={(e) => setFrequency(e.target.value)}>
            <option value="MONTHLY">Monthly</option>
            <option value="QUARTERLY">Quarterly</option>
          </select>
        </label>
        <label className="block text-xs">
          Next update due
          <input type="date" className={inputClass} value={nextUpdateDue} onChange={(e) => setNextDue(e.target.value)} />
        </label>
      </div>
      <FieldError errors={errors} name="donorId" />
      {msg && <FormMessage kind={msg.kind} text={msg.text} />}
      <Button type="submit" variant="outline" size="sm" disabled={busy}>
        {busy ? "Linking…" : "Link donor"}
      </Button>
    </form>
  );
}
