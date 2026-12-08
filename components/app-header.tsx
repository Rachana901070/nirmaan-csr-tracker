// Top bar on every signed-in screen: who you are, your role, and a way back to the role picker.
import Link from "next/link";
import type { CurrentUser } from "@/lib/access";
import { ROLE_LABELS } from "@/lib/roles";

export function AppHeader({ user }: { user: CurrentUser }) {
  return (
    <header className="border-b">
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
    </header>
  );
}