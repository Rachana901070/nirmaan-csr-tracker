"use client";
// Partnerships: add a donor (R2, create only). Contact details stay on Partnerships screens.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { FieldErrors } from "@/lib/validation";
import { sendJson } from "@/lib/send-json";
import { FieldError, FormMessage, inputClass } from "./fields";

export function NewDonorForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [contactPerson, setPerson] = useState("");
  const [contactEmail, setEmail] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    const { ok, data } = await sendJson("/api/donors", "POST", { name, contactPerson, contactEmail });
    setBusy(false);
    if (!ok) {
      setErrors(data.fieldErrors ?? {});
      if (!data.fieldErrors) setMsg({ kind: "error", text: data.error ?? "Could not add the donor." });
      return;
    }
    setErrors({});
    setName("");
    setPerson("");
    setEmail("");
    setMsg({ kind: "ok", text: `Donor "${data.donor.name}" added. You can now link it to a project.` });
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3 rounded-2xl border border-slate-200/70 bg-white shadow-card p-4">
      <h2 className="font-semibold">Add a donor</h2>
      <label className="block text-xs font-medium">
        Donor name
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} />
        <FieldError errors={errors} name="name" />
      </label>
      <label className="block text-xs font-medium">
        Contact person
        <input className={inputClass} value={contactPerson} onChange={(e) => setPerson(e.target.value)} />
        <FieldError errors={errors} name="contactPerson" />
      </label>
      <label className="block text-xs font-medium">
        Contact email
        <input type="email" className={inputClass} value={contactEmail} onChange={(e) => setEmail(e.target.value)} />
        <FieldError errors={errors} name="contactEmail" />
      </label>
      {msg && <FormMessage kind={msg.kind} text={msg.text} />}
      <Button type="submit" disabled={busy}>
        {busy ? "Adding…" : "Add donor"}
      </Button>
    </form>
  );
}
