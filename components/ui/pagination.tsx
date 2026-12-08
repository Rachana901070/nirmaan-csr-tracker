// Numbered pagination (19a.2): previous and next chevrons, page numbers, the current page filled teal.
// Long ranges collapse to 1 … 4 5 6 … 12. Plain links, so it works without JavaScript.
import Link from "next/link";
import { IconChevronLeft, IconChevronRight } from "@/components/ui/icons";

export function pageList(page: number, pages: number): (number | "gap")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push("gap");
    out.push(n);
  });
  return out;
}

const box = "inline-flex size-10 items-center justify-center rounded-xl border text-sm font-medium transition";

export function Pagination({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages <= 1) return null;
  const arrow = (to: number, label: string, icon: React.ReactNode) =>
    to >= 1 && to <= pages ? (
      <Link href={href(to)} aria-label={label} className={`${box} border-slate-200 bg-white text-slate-700 shadow-sm hover:border-brand hover:text-brand-strong`}>{icon}</Link>
    ) : (
      <span aria-hidden="true" className={`${box} border-slate-100 bg-slate-50 text-slate-300`}>{icon}</span>
    );
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-center gap-2">
      {arrow(page - 1, "Previous page", <IconChevronLeft size={18} />)}
      {pageList(page, pages).map((n, i) =>
        n === "gap" ? (
          <span key={`g${i}`} className="px-1 text-slate-400">…</span>
        ) : n === page ? (
          <span key={n} aria-current="page" className={`${box} border-brand bg-brand text-white shadow-sm`}>{n}</span>
        ) : (
          <Link key={n} href={href(n)} aria-label={`Page ${n}`} className={`${box} border-slate-200 bg-white text-slate-700 shadow-sm hover:border-brand hover:text-brand-strong`}>{n}</Link>
        ),
      )}
      {arrow(page + 1, "Next page", <IconChevronRight size={18} />)}
    </nav>
  );
}
