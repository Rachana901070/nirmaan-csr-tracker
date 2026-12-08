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
import { IconUsers } from "@/components/ui/icons";
import { LeafMark, SidebarWaves } from "@/components/ui/decor";

/** Short enough to fit under the brand name without being cut off. */
const WORKSPACE_LABELS: Record<CurrentUser["role"], string> = {
  OPERATIONS_MANAGER: "Operations workspace",
  PARTNERSHIPS: "Partnerships workspace",
  VIEWER: "Leadership view (read-only)",
};

/** narrow: forms and single records. default: lists. wide: tables and side-by-side review. */
const WIDTHS = { narrow: "max-w-3xl", default: "max-w-5xl", wide: "max-w-7xl" } as const;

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
  const homeHref = items[0]?.href ?? "/";
  const brand = (tone: "dark" | "light") => (
    <Link href={homeHref} className="flex min-w-0 items-center gap-2.5 rounded-lg">
      <span className="shrink-0 drop-shadow-sm">
        <LeafMark size={tone === "dark" ? 42 : 36} tone={tone} />
      </span>
      <span className="min-w-0 leading-tight">
        <span className={`block truncate font-semibold ${tone === "dark" ? "text-[17px] text-white" : "text-[15px] text-slate-900"}`}>Nirmaan CSR Portal</span>
        <span className={`block truncate ${tone === "dark" ? "text-[13px] text-teal-50/80" : "text-xs text-muted-foreground"}`}>
          {WORKSPACE_LABELS[user.role]}
        </span>
      </span>
    </Link>
  );

  const account = (tone: "dark" | "light") => (
    <div className="space-y-3">
      <div className="flex items-center gap-2.5">
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
            tone === "dark" ? "bg-white/15 text-white ring-1 ring-white/20" : "bg-slate-100 text-slate-700"
          }`}
          aria-hidden="true"
        >
          {initials(name)}
        </span>
        <div className="min-w-0">
          <p className={`truncate text-sm font-medium ${tone === "dark" ? "text-white" : ""}`}>{name}</p>
          <p className={`truncate text-xs ${tone === "dark" ? "text-teal-100/75" : "text-muted-foreground"}`}>{ROLE_LABELS[user.role]}</p>
        </div>
      </div>
      <span className="inline-block whitespace-nowrap rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">
        Demo · fictional data
      </span>
      <Link
        href="/"
        className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
          tone === "dark" ? "border-white/25 text-white hover:bg-white/10" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
        }`}
      >
        <IconUsers size={16} />
        Switch person
      </Link>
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
          <div className="relative flex h-24 shrink-0 items-center px-5">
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
