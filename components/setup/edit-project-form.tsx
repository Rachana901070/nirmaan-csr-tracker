"use client";
// Partnerships: edit a project's details and state (R1). Archive and restore have their own
// confirmation (ConfirmAction), so the state picker here offers Active, On hold and Completed only.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { FieldErrors } from "@/lib/validation";
import { sendJson } from "@/lib/send-json";
import { FieldError, FormMessage, inputClass } from "./fields";
import { HierarchySelects } from "@/components/hierarchy/hierarchy-selects";
import type { VerticalOption } from "@/lib/hierarchy/hierarchy";

type Values = { name: string; verticalId: string; programId: string; location: string; startDate: string; endDate: string; operationsManagerId: string; state: string };

export function EditProjectForm({ projectId, initial, opsManagers, tree }: { projectId: string; initial: Values; opsManagers: { id: string; name: string }[]; tree: VerticalOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!form.programId) return setErrors({ programId: ["Choose a program."] });
    setBusy(true);
    const { ok, data } = await sendJson(`/api/projects/${projectId}`, "PATCH", form);
    setBusy(false);
    if (!ok) {
      setErrors(data.fieldErrors ?? {});
      return setMsg({ kind: "error", text: data.error ?? "Could not save the project." });
    }
    setErrors({});
    setMsg({ kind: "ok", text: data.changed ? "Project saved." : "Nothing changed." });
    router.refresh();
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="py-1 text-sm underline underline-offset-4">
        Edit details
      </button>
    );
  }
  return (
    <form onSubmit={onSubmit} noValidate className="w-full space-y-2 rounded-lg border bg-slate-50 p-3">
      <label className="block text-xs font-medium">
        Project name
        <input className={inputClass} value={form.name} onChange={set("name")} />
        <FieldError errors={errors} name="name" />
      </label>
      <HierarchySelects tree={tree} verticalId={form.verticalId} programId={form.programId} errors={errors}
        onChange={(h) => setForm({ ...form, ...h })} />
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block text-xs font-medium">
          Location
          <input className={inputClass} value={form.location} onChange={set("location")} />
          <FieldError errors={errors} name="location" />
        </label>
        <label className="block text-xs font-medium">
          Start date
          <input type="date" className={inputClass} value={form.startDate} onChange={set("startDate")} />
          <FieldError errors={errors} name="startDate" />
        </label>
        <label className="block text-xs font-medium">
          End date
          <input type="date" className={inputClass} value={form.endDate} onChange={set("endDate")} />
          <FieldError errors={errors} name="endDate" />
        </label>
        <label className="block text-xs font-medium">
          Operations Manager
          <select className={inputClass} value={form.operationsManagerId} onChange={set("operationsManagerId")}>
            {opsManagers.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
          <FieldError errors={errors} name="operationsManagerId" />
        </label>
        <label className="block text-xs font-medium">
          State
          <select className={inputClass} value={form.state} onChange={set("state")}>
            <option value="ACTIVE">Active</option>
            <option value="ON_HOLD">On hold</option>
            <option value="COMPLETED">Completed</option>
          </select>
        </label>
      </div>
      <p className="text-xs text-muted-foreground">Only Active projects appear on the Ops home, the status view and new donor updates.</p>
      {msg && <FormMessage kind={msg.kind} text={msg.text} />}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => { setOpen(false); setForm(initial); setErrors({}); setMsg(null); }}>Close</Button>
      </div>
    </form>
  );
}
