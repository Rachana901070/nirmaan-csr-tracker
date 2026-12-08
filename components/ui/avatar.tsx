// Initials avatar (Task 19a.2), used for people and donors. Initials only: no logos or photos are
// stored, so none are shown. The colour is picked from the name, so it stays the same everywhere.
const COLOURS = ["bg-teal-100 text-teal-800", "bg-sky-100 text-sky-800", "bg-violet-100 text-violet-800", "bg-amber-100 text-amber-900", "bg-rose-100 text-rose-800", "bg-emerald-100 text-emerald-800"];

export function initialsOf(name: string): string {
  const words = name.replace(/\(.*?\)/g, "").split(/\s+/).filter((w) => /^[A-Za-z]/.test(w));
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? words[1][0] : "")).toUpperCase() || "?";
}

export function Avatar({ name, size = "sm" }: { name: string; size?: "xs" | "sm" | "md" }) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const dims = { xs: "size-6 text-[11px]", sm: "size-7 text-[11px]", md: "size-9 text-xs" }[size];
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${dims} ${COLOURS[h % COLOURS.length]}`} aria-hidden="true">
      {initialsOf(name)}
    </span>
  );
}
