// A full-width collapsible section (Partnerships refinements): heading, optional icon and count, and a chevron.
// A native <details> element, so it works with the keyboard (Tab to the heading, Enter or Space toggles) and screen
// readers with no JavaScript, and each section opens and closes on its own. The open state on first load comes from
// the server (for example, kept open while paging a list inside it).
import { IconChevronDown } from "@/components/ui/icons";

export function AccordionSection({
  id,
  title,
  icon,
  count,
  description,
  defaultOpen = false,
  children,
  className = "",
  bodyClassName = "px-4 pb-4 pt-1",
}: {
  id: string;
  title: string;
  icon?: React.ReactNode;
  count?: number | string;
  description?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <details id={id} open={defaultOpen} className={`group/acc scroll-mt-20 rounded-2xl border border-slate-200/70 bg-white shadow-card ${className}`}>
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3 transition-colors hover:bg-slate-50/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
        {icon && <span className="text-brand" aria-hidden="true">{icon}</span>}
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-base font-semibold text-slate-900 lg:text-section">{title}</span>
            {count !== undefined && <span className="text-label tabular-nums text-slate-500">({count})</span>}
          </span>
          {description && <span className="block text-meta text-muted-foreground">{description}</span>}
        </span>
        <IconChevronDown size={18} aria-hidden="true" className="shrink-0 text-slate-400 transition-transform duration-200 group-open/acc:rotate-180 motion-reduce:transition-none" />
      </summary>
      <div className={`accordion-body border-t border-slate-100 ${bodyClassName}`}>{children}</div>
    </details>
  );
}
