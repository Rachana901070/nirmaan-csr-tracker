"use client";
// Phone and tablet top bar (Tasks 19a, 19a.2): menu button, brand, alerts bell and your initials.
// The menu slides in from the left over the page with the same sections as the desktop sidebar.
// It closes on navigation, on Escape and on a tap outside it.
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MenuWave } from "@/components/ui/decor";
import { NavLinks } from "@/components/shell/nav-links";
import type { NavItem } from "@/components/shell/nav-config";
import { IconBell, IconMenu, IconX } from "@/components/ui/icons";

export function MobileNav({
  items,
  alerts,
  active,
  brand,
  account,
  initials,
}: {
  items: NavItem[];
  alerts: number | null;
  active?: string;
  brand: React.ReactNode;
  account: React.ReactNode;
  initials: string;
}) {
  // The menu remembers the path it was opened on, so it is closed again as soon as the path changes.
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const setOpen = (next: boolean) => setOpenOn(next ? pathname : null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="sticky top-0 z-30 lg:hidden">
      <div className="flex h-16 items-center gap-2 border-b bg-white/90 px-3 backdrop-blur">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="mobile-menu"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border bg-white text-slate-700 shadow-sm hover:bg-slate-50"
        >
          {open ? <IconX size={20} /> : <IconMenu size={20} />}
          <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
        </button>
        <div className="min-w-0 flex-1">{brand}</div>
        {alerts !== null && (
          <Link
            href="/alerts"
            className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100"
            aria-label={alerts ? `Alerts, ${alerts} unread` : "Alerts"}
          >
            <IconBell size={20} />
            {alerts > 0 && (
              <span className="absolute right-0.5 top-0.5 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[11px] font-semibold leading-[18px] text-white ring-2 ring-white">
                {alerts > 99 ? "99+" : alerts}
              </span>
            )}
          </Link>
        )}
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700" aria-hidden="true">
          {initials}
        </span>
      </div>
      {open && (
        <>
          <button
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            onClick={() => setOpen(false)}
            className="fixed inset-0 top-16 z-30 bg-slate-900/20 backdrop-blur-[1px]"
          />
          <nav
            id="mobile-menu"
            aria-label="Sections"
            className="fixed left-2 top-[4.5rem] z-40 max-h-[calc(100dvh-5rem)] w-72 max-w-[calc(100vw-1rem)] space-y-3 overflow-y-auto overflow-x-hidden rounded-2xl border bg-white p-3 pb-12 shadow-card-hover"
          >
            <NavLinks items={items} alerts={alerts} active={active} onNavigate={() => setOpen(false)} />
            <div className="relative z-10 border-t px-1 pt-3">{account}</div>
            <MenuWave />
          </nav>
        </>
      )}
    </div>
  );
}
