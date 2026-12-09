// The frame around every signed-in page (Task 19a, P1): a full-length sidebar on desktop (its menu stays in view) (1024 px and up),
// a top bar with a menu on phones and tablets, and the page content in a width that suits the page.
// Replaces components/app-header.tsx. Rendering it also checks for new due-date alerts (T17, M1).
import Link from "next/link";
import type { CurrentUser } from "@/lib/access";
import { ROLE_LABELS } from "@/lib/roles";
import { syncDueAlerts, unreadAlertCount } from "@/lib/alerts";
import { NAV_BY_ROLE, displayName, roleHasAlerts } from "@/components/shell/nav-config";
import { NavLinks } from "@/components/shell/nav-links";
import { MobileNav } from "@/components/shell/mobile-nav";
import { SignOutButton } from "@/components/shell/sign-out-button";
import { isDemoMode } from "@/lib/demo-mode";
import { SidebarWaves } from "@/components/ui/decor";
import { BrandMark } from "@/components/brand/brand-mark";

/** Short enough to fit under the brand name without being cut off. */
const WORKSPACE_LABELS: Record<CurrentUser["role"], string> = {
  OPERATIONS_MANAGER: "Operations workspace",
  PARTNERSHIPS: "Partnerships workspace",
  VIEWER: "Leadership view (read-only)",
};

/** narrow: forms and single records. default: lists. wide: tables and side-by-side review. */
const WIDTHS = { narrow: "max-w-3xl xl:max-w-4xl", default: "max-w-5xl xl:max-w-6xl", wide: "max-w-7xl" } as const;

export async function AppShell({
  user,
  active,
  width = "default",
  children,
}: {
  user: CurrentUser;
  /** Force which section is highlighted, when the path alone can't tell (e.g. a shared history page). */
  active?: string;
  width?: keyof typeof WIDTHS;
  children: React.ReactNode;
}) {
  const items = NAV_BY_ROLE[user.role];
  let alerts: number | null = null;
  if (roleHasAlerts(user.role)) {
    alerts = 0;
    try {
      await syncDueAlerts(user);
      alerts = await unreadAlertCount(user.id);
    } catch (error) {
      console.error("alerts check failed", error); // alerts must never break a page
    }
  }

  const name = displayName(user.name);
  const demo = isDemoMode();
  const homeHref = items[0]?.href ?? "/";
  // UI refinements 03: the official Nirmaan logo (same file as the sign-in page). Its navy wordmark needs a light
  // background, so on the teal sidebar it sits on a white panel; on the white phone bar it sits directly.
  const brand = (tone: "dark" | "light") =>
    tone === "dark" ? (
      <div className="w-full">
        <Link href={homeHref} className="flex items-center justify-center rounded-2xl bg-white px-4 py-3.5 shadow-md ring-1 ring-white/40">
          <BrandMark height={70} />
        </Link>
        <p className="mt-3 truncate px-1 text-[15px] font-semibold text-white">CSR Portal</p>
        <p className="truncate px-1 text-sm text-teal-50/80">{WORKSPACE_LABELS[user.role]}</p>
      </div>
    ) : (
      <Link href={homeHref} className="flex min-w-0 items-center gap-2.5 rounded-lg">
        <span className="shrink-0">
          <BrandMark height={32} />
        </span>
        <span className="hidden min-w-0 truncate border-l border-slate-200 pl-2.5 text-xs leading-tight text-muted-foreground sm:block">{WORKSPACE_LABELS[user.role]}</span>
      </Link>
    );

  const account = (tone: "dark" | "light") => (
    <div className="space-y-3">
      <div className="flex items-center gap-2.5">
        <span
          className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${tone === "dark" ? "size-11 text-sm" : "size-9 text-xs"} ${
            tone === "dark" ? "bg-white/15 text-white ring-1 ring-white/20" : "bg-slate-100 text-slate-700"
          }`}
          aria-hidden="true"
        >
          {initials(name)}
        </span>
        <div className="min-w-0">
          <p className={`truncate font-semibold ${tone === "dark" ? "text-base text-white" : "text-sm"}`}>{name}</p>
          <p className={`truncate ${tone === "dark" ? "text-sm text-teal-50/85" : "text-xs text-muted-foreground"}`}>{ROLE_LABELS[user.role]}</p>
        </div>
      </div>
      {demo && (
        <span className="inline-block whitespace-nowrap rounded-md bg-amber-100 px-2 py-0.5 text-badge font-semibold text-amber-900">
          Demo · fictional data
        </span>
      )}
      <SignOutButton demo={demo} tone={tone} />
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-1 bg-page">
      <a href="#content" className="sr-only z-50 rounded bg-white px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:left-2 focus:top-2">
        Skip to content
      </a>

      {/* Desktop sidebar: its background runs the full length of the page; the menu inside stays in view. */}
      <aside className="relative hidden w-64 shrink-0 bg-gradient-to-b from-sidebar-from via-sidebar-to to-[#0b3b3a] lg:block" aria-label="Workspace">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <SidebarWaves />
          <div className="absolute -right-20 top-40 size-56 rounded-full bg-teal-300/10 blur-3xl" />
        </div>
        <div className="sticky top-0 flex h-dvh flex-col overflow-hidden">
          <div className="relative shrink-0 px-5 pb-5 pt-6">
            {brand("dark")}
          </div>
          <div className="relative mx-5 h-px bg-gradient-to-r from-white/0 via-white/25 to-white/0" />
          <nav aria-label="Sections" className="relative flex-1 overflow-y-auto px-3 py-5">
            <NavLinks items={items} alerts={alerts} active={active} tone="dark" />
          </nav>
          <div className="relative p-4">{account("dark")}</div>
        </div>
      </aside>

      <div className="relative isolate flex min-w-0 flex-1 flex-col">
        {/* A soft wash behind the page title on phones. Purely visual. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-0 -z-10 h-48 w-full bg-[radial-gradient(ellipse_at_top_right,var(--brand-soft),transparent_65%)] md:hidden"
        />

        <MobileNav items={items} alerts={alerts} active={active} brand={brand("light")} account={account("light")} initials={initials(name)} />

        <main id="content" className={`mx-auto w-full ${WIDTHS[width]} flex-1 px-4 py-5 sm:px-6 lg:px-10 lg:py-10`}>
          {children}
        </main>
      </div>
    </div>
  );
}

function initials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}
