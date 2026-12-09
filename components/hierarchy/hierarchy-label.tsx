// "Education › Foundational Literacy": the subtle hierarchy line used on cards, accordions and lists (verticals plan).
// Screen readers hear "Education, Foundational Literacy" (the chevron is decorative).
export function HierarchyLabel({ program, className = "" }: { program: { name: string; vertical: { name: string } } | null | undefined; className?: string }) {
  if (!program) return null;
  return (
    <span className={className}>
      {program.vertical.name}
      <span aria-hidden className="mx-1 text-slate-300">›</span>
      <span className="sr-only">, </span>
      {program.name}
    </span>
  );
}
