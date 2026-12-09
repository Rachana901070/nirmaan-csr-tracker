"use client";

// Planned activities editor (decisions A14 change, ms-7, ms-8): Partnerships add, edit and remove short lines.
// One compact input per activity, a remove button on each, and "Add activity". Enter in a line adds the next one.
// Informational only: no ticks, dates or owners.
import { useRef } from "react";
import { MAX_ACTIVITY_CHARS, MAX_PLANNED_ACTIVITIES } from "@/lib/validation/milestone";
import { IconPlus, IconX } from "@/components/ui/icons";

export function PlannedActivitiesInput({
  value,
  onChange,
  error,
  idPrefix,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  error?: string;
  idPrefix: string;
}) {
  // The line to focus once React has rendered it (set by add and remove, used by the input's ref callback).
  const pendingFocus = useRef<number | null>(null);
  const full = value.length >= MAX_PLANNED_ACTIVITIES;

  function focusLine(i: number) {
    pendingFocus.current = i;
  }
  function add(at = value.length) {
    if (full) return;
    focusLine(at);
    onChange([...value.slice(0, at), "", ...value.slice(at)]);
  }
  function remove(i: number) {
    if (value.length > 1) focusLine(Math.max(0, i - 1));
    onChange(value.filter((_, j) => j !== i));
  }

  return (
    <fieldset className="space-y-1.5">
      <legend className="text-xs font-medium">
        Planned activities <span className="font-normal text-muted-foreground">(optional, shown to the Operations Manager)</span>
      </legend>
      {value.length > 0 && (
        <ol className="space-y-1.5">
          {value.map((a, i) => (
            <li key={i} className="flex items-center gap-1.5">
              <span className="w-5 shrink-0 text-right text-xs tabular-nums text-slate-400" aria-hidden="true">
                {i + 1}.
              </span>
              <input
                ref={(el) => {
                  if (el && pendingFocus.current === i) {
                    pendingFocus.current = null;
                    el.focus();
                  }
                }}
                id={`${idPrefix}-activity-${i}`}
                aria-label={`Planned activity ${i + 1}`}
                className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-sm outline-none transition-colors focus:border-brand"
                value={a}
                maxLength={MAX_ACTIVITY_CHARS}
                placeholder="e.g. Procure construction materials"
                onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    add(i + 1);
                  }
                }}
              />
              <button
                type="button"
                onClick={() => remove(i)}
                className="flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
                aria-label={`Remove planned activity ${i + 1}`}
              >
                <IconX size={16} />
              </button>
            </li>
          ))}
        </ol>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button
        type="button"
        onClick={() => add()}
        disabled={full}
        className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm font-medium text-brand-strong transition-colors hover:bg-brand-soft disabled:text-slate-400 disabled:hover:bg-transparent"
      >
        <IconPlus size={16} />
        {full ? `Up to ${MAX_PLANNED_ACTIVITIES} activities` : "Add activity"}
      </button>
    </fieldset>
  );
}
