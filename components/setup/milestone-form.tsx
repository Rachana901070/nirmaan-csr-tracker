"use client";

// Operations Manager: add a milestone, or change one's title or due date (A14).
// A due date outside the project dates is saved but warned (Step 4).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { fieldErrorsOf, milestoneCreateSchema, type FieldErrors } from "@/lib/validation";
import { sendJson } from "@/lib/send-json";
import { FieldError, FormMessage, inputClass } from "./fields";

type Props =
  | { mode: "add"; projectId: string }
  | { mode: "edit"; milestoneId: string; title: string; plannedDueDate: string };

export function MilestoneForm(props: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(props.mode === "edit" ? props.title : "");
  const [plannedDueDate, setDue] = useState(props.mode === "edit" ? props.plannedDueDate : "");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [msg, setMsg] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const unchanged = props.mode === "edit" && title === props.title && plannedDueDate === props.plannedDueDate;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const check = milestoneCreateSchema.safeParse({ title, plannedDueDate });
    if (!check.success) return setErrors(fieldErrorsOf(check.error).fieldErrors);
    setErrors({});
    setBusy(true);
    const { ok, data } =
      props.mode === "add"
        ? await sendJson(`/api/projects/${props.projectId}/milestones`, "POST", { title, plannedDueDate })
        : await sendJson(`/api/milestones/${props.milestoneId}`, "PATCH", { title, plannedDueDate });
    setBusy(false);
    if (!ok) {
      setErrors(data.fieldErrors ?? {});
      return setMsg({ kind: "error", text: data.error ?? "Could not save." });
    }
    if (props.mode === "add") {
      setTitle("");
      setDue("");
    }
    setMsg(data.warning ? { kind: "warn", text: data.warning } : { kind: "ok", text: props.mode === "add" ? "Milestone added." : "Saved." });
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <label className="block text-xs font-medium">
          {props.mode === "add" ? "New milestone" : "Title"}
          <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Teacher training completed" />
          <FieldError errors={errors} name="title" />
        </label>
        <label className="block text-xs font-medium">
          Planned due date
          <input type="date" className={inputClass} value={plannedDueDate} onChange={(e) => setDue(e.target.value)} />
          <FieldError errors={errors} name="plannedDueDate" />
        </label>
      </div>
      {msg && <FormMessage kind={msg.kind} text={msg.text} />}
      <Button type="submit" size="sm" variant={props.mode === "add" ? "default" : "outline"} disabled={busy || unchanged}>
        {busy ? "Saving…" : props.mode === "add" ? "Add milestone" : "Save"}
      </Button>
    </form>
  );
}
