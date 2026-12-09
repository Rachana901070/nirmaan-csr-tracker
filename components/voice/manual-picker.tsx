"use client";

// Quick voice update (E3): "Choose by hand". The person's own milestones on their active projects, grouped by project.
// Nothing is preselected.
export type PickerGroup = { projectId: string; projectName: string; milestones: { id: string; title: string; status: string }[] };

export function ManualPicker({ groups, value, onChange, projectId }: { groups: PickerGroup[]; value: string; onChange: (id: string) => void; projectId?: string }) {
  const shown = projectId ? groups.filter((g) => g.projectId === projectId) : groups;
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium">Milestone</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/15"
      >
        <option value="">Choose a milestone…</option>
        {shown.map((g) => (
          <optgroup key={g.projectId} label={g.projectName}>
            {g.milestones.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title} ({m.status})
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
