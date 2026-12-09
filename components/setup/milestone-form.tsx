"use client";

// Partnerships: add a milestone, or change its title, due date or planned activities (decision A14 change, ms-1).
// A due date outside the project dates is saved but warned (Step 4).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { fieldErrorsOf, milestoneCreateSchema, type FieldErrors } from "@/lib/validation";
import { sendJson } from "@/lib/send-json";
import { FieldError, FormMessage, inputClass } from "./fields";
import { PlannedActivitiesInput } from "./planned-activities-input";

type Props =
  | { mode: "add"; projectId: string }
  | { mode: "edit"; milestoneId: string; title: string; plannedDueDate: string; plannedActivities: string[] };

const clean = (list: string[]) => list.map((a) => a.trim()).filter(Boolean);
const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export function MilestoneForm(props: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(props.mode === "edit" ? props.title : "");
  const [plannedDueDate, setDue] = useState(props.mode === "edit" ? props.plannedDueDate : "");
  const [activities, setActivities] = useState<string[]>(props.mode === "edit" ? props.plannedActivities : []);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [msg, setMsg] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const unchanged =
    props.mode === "edit" && title === props.title && plannedDueDate === props.plannedDueDate && sameList(clean(activities), props.plannedActivities);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const plannedActivities = clean(activities);
    const check = milestoneCreateSchema.safeParse({ title, plannedDueDate, plannedActivities });
    if (!check.success) return setErrors(fieldErrorsOf(check.error).fieldErrors);
    setErrors({});
    setBusy(true);
    const { ok, data } =
      props.mode === "add"
        ? await sendJson(`/api/projects/${props.projectId}/milestones`, "POST", { title, plannedDueDate, plannedActivities })
        : await sendJson(`/api/milestones/${props.milestoneId}`, "PATCH", { title, plannedDueDate, plannedActivities });
    setBusy(false);
    if (!ok) {
      setErrors(data.fieldErrors ?? {});
      return setMsg({ kind: "error", text: data.error ?? "Could not save." });
    }
    if (props.mode === "add") {
      setTitle("");
      setDue("");
      setActivities([]);
    } else {
      setActivities(plannedActivities);
    }
    setMsg(data.warning ? { kind: "warn", text: data.warning } : { kind: "ok", text: props.mode === "add" ? "Milestone added." : "Saved." });
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <label className="block text-xs font-medium">
          {props.mode === "add" ? "Milestone title" : "Title"}
          <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Teacher training completed" />
          <FieldError errors={errors} name="title" />
        </label>
        <label className="block text-xs font-medium">
          Planned due date
          <input type="date" className={inputClass} value={plannedDueDate} onChange={(e) => setDue(e.target.value)} />
          <FieldError errors={errors} name="plannedDueDate" />
        </label>
      </div>
      <PlannedActivitiesInput
        idPrefix={props.mode === "add" ? `new-${props.projectId}` : props.milestoneId}
        value={activities}
        onChange={(next) => {
          setActivities(next);
          setMsg(null);
        }}
        error={Object.entries(errors).find(([k]) => k.startsWith("plannedActivities"))?.[1]?.[0]}
      />
      {msg && <FormMessage kind={msg.kind} text={msg.text} />}
      <Button type="submit" size="sm" variant={props.mode === "add" ? "default" : "outline"} disabled={busy || unchanged}>
        {busy ? "Saving…" : props.mode === "add" ? "Add milestone" : "Save milestone"}
      </Button>
    </form>
  );
}
