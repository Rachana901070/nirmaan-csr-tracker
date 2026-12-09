"use client";

// Partnerships: create a project and assign its Operations Manager (A14). Minimal fields (frontend plan).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { fieldErrorsOf, projectCreateSchema, type FieldErrors } from "@/lib/validation";
import { sendJson } from "@/lib/send-json";
import { FieldError, FormMessage, inputClass } from "./fields";
import { HierarchySelects } from "@/components/hierarchy/hierarchy-selects";
import type { VerticalOption } from "@/lib/hierarchy/hierarchy";

const EMPTY = { name: "", verticalId: "", programId: "", location: "", startDate: "", endDate: "", operationsManagerId: "" };

export function NewProjectForm({ opsManagers, tree }: { opsManagers: { id: string; name: string }[]; tree: VerticalOption[] }) {
  const router = useRouter();
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.value });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const check = projectCreateSchema.safeParse(form);
    if (!check.success) return setErrors(fieldErrorsOf(check.error).fieldErrors);
    setErrors({});
    setBusy(true);
    const { ok, data } = await sendJson("/api/projects", "POST", form);
    setBusy(false);
    if (!ok) {
      setErrors(data.fieldErrors ?? {});
      return setMsg({ kind: "error", text: data.error ?? "Could not create the project." });
    }
    setForm(EMPTY);
    setMsg({ kind: "ok", text: `Created "${data.project.name}". Open it in the list below to link donors.` });
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3 rounded-2xl border border-slate-200/70 bg-white shadow-card p-4">
      <h2 className="font-semibold">New project</h2>
      <label className="block text-xs font-medium">
        Project name
        <input className={inputClass} value={form.name} onChange={set("name")} />
        <FieldError errors={errors} name="name" />
      </label>
      <HierarchySelects tree={tree} verticalId={form.verticalId} programId={form.programId} errors={errors}
        onChange={(h) => setForm({ ...form, ...h })} />
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block text-xs font-medium sm:col-span-2">
          Location
          <input className={inputClass} value={form.location} onChange={set("location")} placeholder="District, State" />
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
      </div>
      <label className="block text-xs font-medium">
        Operations Manager
        <select className={inputClass} value={form.operationsManagerId} onChange={set("operationsManagerId")}>
          <option value="">Choose…</option>
          {opsManagers.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        <FieldError errors={errors} name="operationsManagerId" />
      </label>
      {msg && <FormMessage kind={msg.kind} text={msg.text} />}
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? "Creating…" : "Create project"}
      </Button>
    </form>
  );
}
