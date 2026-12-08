
// Top bar on every signed-in screen: who you are, your role, section links, and a way back to the role picker.
import Link from "next/link";
import type { CurrentUser } from "@/lib/access";
import { ROLE_LABELS } from "@/lib/roles";

const NAV: Record<CurrentUser["role"], { href: string; label: string }[]> = {
  OPERATIONS_MANAGER: [],
  PARTNERSHIPS: [
    { href: "/status", label: "Status" },
    { href: "/partnerships", label: "Donor updates" },
    { href: "/partnerships/projects", label: "Projects" },
  ],
  VIEWER: [],
};

export function AppHeader({ user, active }: { user: CurrentUser; active?: string }) {
  const nav = NAV[user.role];
  return (
    <header className="border-b bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{user.name}</p>
          <p className="text-xs text-muted-foreground">{ROLE_LABELS[user.role]}</p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">Demo</span>
          <Link href="/" className="text-sm underline underline-offset-4">
            Switch role
          </Link>
        </div>
      </div>
      {nav.length > 0 && (
        <nav className="mx-auto flex max-w-5xl gap-1 px-2" aria-label="Sections">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active === n.href ? "page" : undefined}
              className={`border-b-2 px-3 py-2 text-sm ${
                active === n.href ? "border-slate-900 font-semibold" : "border-transparent text-muted-foreground"
              }`}
            >
              {n.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
