// Page title block used on every signed-in page (Task 19a): an optional back link, a small line above
// the title (project, location), the title, one line of purpose, and actions on the right on wide screens.
import Link from "next/link";
import { IconChevronLeft } from "@/components/ui/icons";
import { HeaderIllustration } from "@/components/ui/decor";

export function PageHeader({
  title,
  description,
  eyebrow,
  back,
  actions,
  icon,
  children,
}: {
  /** Optional icon shown before the title on wide screens. */
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  eyebrow?: React.ReactNode;
  back?: { href: string; label: string };
  actions?: React.ReactNode;
  /** Extra lines under the description, such as badges or a step indicator. */
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-3">
      {back && (
        <Link
          href={back.href}
          className="-ml-1 inline-flex items-center gap-0.5 rounded py-1 pr-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <IconChevronLeft size={16} />
          {back.label}
        </Link>
      )}
      {/* Title banner (19a.2): white card with the countryside scene on the right, as in the reference design.
          The scene sits in its own space, so long titles and actions never run into it. Plain on phones. */}
      <div className="relative overflow-hidden sm:rounded-2xl sm:border sm:border-slate-200/70 sm:bg-gradient-to-r sm:from-white sm:via-white sm:to-emerald-50/80 sm:shadow-card">
        <HeaderIllustration className="absolute bottom-0 right-0 hidden aspect-[680/150] w-[min(520px,48%)] md:block" />
        <div className="relative flex flex-col gap-3 sm:px-6 sm:py-5 md:max-w-[60%] lg:py-6">
          <div className="flex min-w-0 items-start gap-3">
            {icon && (
              <span className="mt-1 hidden size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-strong ring-1 ring-inset ring-teal-100 sm:flex" aria-hidden="true">
                {icon}
              </span>
            )}
            <div className="min-w-0 space-y-1">
              {eyebrow && <p className="text-xs font-semibold uppercase tracking-wide text-brand">{eyebrow}</p>}
              <h1 className="text-2xl font-bold leading-tight tracking-tight text-slate-900 lg:text-[1.75rem]">{title}</h1>
              {description && <p className="max-w-2xl text-sm text-slate-600 lg:text-[15px]">{description}</p>}
            </div>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          {children}
        </div>
      </div>
    </div>
  );
}
