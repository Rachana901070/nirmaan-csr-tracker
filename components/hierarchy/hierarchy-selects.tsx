"use client";
// Vertical then Program, for project create and edit (verticals plan, D3: a program is required).
// Program lists only the chosen vertical's programs; changing the vertical clears a program that no longer fits.
import type { VerticalOption } from "@/lib/hierarchy/hierarchy";
import { FieldError, inputClass } from "@/components/setup/fields";
import type { FieldErrors } from "@/lib/validation";

export function HierarchySelects({
  tree, verticalId, programId, onChange, errors,
}: {
  tree: VerticalOption[];
  verticalId: string;
  programId: string;
  onChange: (next: { verticalId: string; programId: string }) => void;
  errors: FieldErrors;
}) {
  const vertical = tree.find((v) => v.id === verticalId);
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="block text-xs font-medium">
        Vertical
        <select className={inputClass} value={verticalId}
          onChange={(e) => {
            const next = tree.find((v) => v.id === e.target.value);
            const keep = next?.programs.some((p) => p.id === programId);
            onChange({ verticalId: e.target.value, programId: keep ? programId : "" });
          }}>
          <option value="">Choose a vertical…</option>
          {tree.map((v) => <option key={v.id} value={v.id}>{v.name}{v.archived ? " (archived)" : ""}</option>)}
        </select>
        <FieldError errors={errors} name="verticalId" />
      </label>
      <label className="block text-xs font-medium">
        Program
        <select className={inputClass} value={programId} disabled={!vertical}
          aria-describedby={!vertical ? "program-hint" : undefined}
          onChange={(e) => onChange({ verticalId, programId: e.target.value })}>
          <option value="">{vertical ? "Choose a program…" : "Choose a vertical first"}</option>
          {vertical?.programs.map((p) => <option key={p.id} value={p.id}>{p.name}{p.archived ? " (archived)" : ""}</option>)}
        </select>
        <FieldError errors={errors} name="programId" />
      </label>
    </div>
  );
}
