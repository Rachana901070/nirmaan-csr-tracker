// Filter dropdown with its label inside the box, above the value (19a.2, as in the reference design).
// The <label> wraps the <select>, so screen readers and getByLabel still find it by its label.
export const filterSelectClass =
  "w-full min-w-0 cursor-pointer truncate bg-transparent pb-2 pl-3 pt-0.5 text-sm font-medium text-slate-900 outline-none focus-visible:outline-none [background-position:right_0.6rem_center]";

export function FilterBox({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex min-h-14 min-w-0 flex-col justify-center rounded-xl border border-slate-200 bg-white transition hover:border-slate-300 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20">
      <span className="truncate px-3 pt-2 text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</span>
      {children}
    </label>
  );
}
