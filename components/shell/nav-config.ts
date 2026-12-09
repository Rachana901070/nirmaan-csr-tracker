// Which sections each role sees in the app shell (Task 19a). Navigation only: every page and API route
// still checks the role on the server, so hiding a link is never the protection.
// No server code here, so client components can import it.
import type { Role } from "@/generated/prisma/enums";

export type NavIcon = "dashboard" | "work" | "status" | "projects" | "donorUpdates" | "import" | "alerts";
export type NavItem = { href: string; label: string; icon: NavIcon };

export const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  OPERATIONS_MANAGER: [
    { href: "/ops", label: "My milestones", icon: "work" },
    { href: "/import", label: "Import milestones", icon: "import" },
  ],
  PARTNERSHIPS: [
    { href: "/status", label: "Project status", icon: "status" },
    { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
    { href: "/partnerships/projects", label: "Projects", icon: "projects" },
    { href: "/partnerships", label: "Donor updates", icon: "donorUpdates" },
    { href: "/import", label: "Import", icon: "import" },
  ],
  VIEWER: [
    { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
    { href: "/status", label: "Project status", icon: "status" },
  ],
};

/** Alerts are for the two working teams; Leadership is read-only and gets none (T17). */
export function roleHasAlerts(role: Role): boolean {
  return role !== "VIEWER";
}

/** The nav item a path belongs to: the longest matching prefix, or the role's first item. */
export function activeHref(items: NavItem[], pathname: string, override?: string): string | undefined {
  if (override) return override;
  if (pathname === "/alerts") return "/alerts";
  let best: string | undefined;
  for (const item of [...items, { href: "/alerts" }]) {
    const match = pathname === item.href || pathname.startsWith(`${item.href}/`);
    if (match && (!best || item.href.length > best.length)) best = item.href;
  }
  return best ?? items[0]?.href;
}

/** Seeded demo names end in "(demo)"; the shell already says it's a demo, so don't repeat it. */
export function displayName(name: string): string {
  return name.replace(/\s*\(demo\)\s*$/i, "");
}
