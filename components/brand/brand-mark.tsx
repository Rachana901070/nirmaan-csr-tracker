// Nirmaan brand mark (portal refinements, section 1): the verified logo from public/brand when it is set in lib/brand.ts,
// otherwise a text wordmark. Proportions come from the file's own size; the logo is never stretched or recoloured.
import { LOGO } from "@/lib/brand";

export function BrandMark({ height = 40, tone = "light", subtitle }: { height?: number; tone?: "light" | "dark"; subtitle?: string }) {
  if (LOGO) {
    return (
      <span className="inline-flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small local asset; keeps its exact proportions in print too */}
        <img src={LOGO.src} alt={LOGO.alt} width={Math.round((LOGO.width / LOGO.height) * height)} height={height} style={{ height, width: "auto" }} />
        {subtitle && <span className={`text-sm font-medium ${tone === "dark" ? "text-teal-50/90" : "text-slate-600"}`}>{subtitle}</span>}
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col leading-none">
      <span className={`font-serif font-semibold tracking-tight ${tone === "dark" ? "text-white" : "text-brand-strong"}`} style={{ fontSize: Math.round(height * 0.62) }}>
        Nirmaan
      </span>
      {subtitle && (
        <span className={`mt-1 text-badge font-medium uppercase tracking-[0.14em] ${tone === "dark" ? "text-teal-50/80" : "text-slate-500"}`}>{subtitle}</span>
      )}
    </span>
  );
}
