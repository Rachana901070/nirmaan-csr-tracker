// Photos on a progress update (Task 19e). Thumbnails load through /api/evidence/:id, which checks the
// viewer's role on every request. Tapping one opens the full photo. Pass canDelete to show "Remove".
import { RemoveEvidenceButton } from "@/components/evidence/remove-evidence-button";
import { IconCamera } from "@/components/ui/icons";

export function EvidenceGallery({ items, canDelete = false }: { items: { id: string; caption: string }[]; canDelete?: boolean }) {
  if (items.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
        <IconCamera size={14} className="text-brand" />
        {items.length} photo{items.length === 1 ? "" : "s"}
      </p>
      <ul className="flex flex-wrap gap-2">
        {items.map((e) => (
          <li key={e.id} className="w-28 space-y-1 sm:w-32">
            <a href={`/api/evidence/${e.id}`} target="_blank" rel="noopener" className="block overflow-hidden rounded-xl ring-1 ring-slate-200 transition hover:ring-brand">
              {/* eslint-disable-next-line @next/next/no-img-element -- private, access-checked image; must not go through the public image optimiser */}
              <img src={`/api/evidence/${e.id}?size=thumb`} alt={e.caption} loading="lazy" className="aspect-[4/3] w-full bg-slate-100 object-cover" />
            </a>
            <p className="line-clamp-2 text-[11px] leading-snug text-slate-600">{e.caption}</p>
            {canDelete && <RemoveEvidenceButton id={e.id} caption={e.caption} />}
          </li>
        ))}
      </ul>
    </div>
  );
}
