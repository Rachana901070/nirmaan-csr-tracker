"use client";
// Section links for the sidebar and the phone menu (Task 19a). Client-side only to read the current path.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeHref, type NavIcon, type NavItem } from "@/components/shell/nav-config";
import { IconActivity, IconBell, IconFileText, IconFolder, IconListChecks, IconUpload, IconGauge, IconBarChart } from "@/components/ui/icons";

const ICONS: Record<NavIcon, (p: { size?: number }) => React.ReactNode> = {
  dashboard: IconGauge,
  work: IconListChecks,
  status: IconActivity,
  projects: IconFolder,
  donorUpdates: IconFileText,
  import: IconUpload,
  alerts: IconBell,
  reports: IconBarChart,
};

export function NavLinks({
  items,
  alerts,
  active,
  onNavigate,
  tone = "light",
}: {
  /** dark: on the teal desktop sidebar. light: in the white phone menu. */
  tone?: "dark" | "light";
  items: NavItem[];
  /** Unread alert count, or null when the role has no alerts. */
  alerts: number | null;
  active?: string;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const all: NavItem[] = alerts === null ? items : [...items, { href: "/alerts", label: "Alerts", icon: "alerts" }];
  const current = activeHref(items, pathname, active);
  return (
    <ul className="space-y-0.5">
      {all.map((item) => {
        const Icon = ICONS[item.icon];
        const isActive = current === item.href;
        const count = item.href === "/alerts" ? alerts : null;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={isActive ? "page" : undefined}
              aria-label={count ? `${item.label}, ${count} unread` : undefined}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-3 transition-colors duration-150 ${
                tone === "dark"
                  ? isActive
                    ? "bg-gradient-to-r from-teal-300/35 to-teal-300/15 text-[17px] font-semibold text-white shadow-sm ring-1 ring-inset ring-white/15"
                    : "text-[17px] text-teal-50/90 hover:bg-white/10 hover:text-white"
                  : isActive
                    ? "bg-brand-soft text-sm font-semibold text-brand-strong"
                    : "text-sm text-slate-700 hover:bg-slate-100"
              }`}
            >
              <span className={tone === "dark" ? (isActive ? "text-white" : "text-teal-100/70") : isActive ? "text-brand" : "text-slate-500"}>
                <Icon size={tone === "dark" ? 22 : 20} />
              </span>
              <span className="flex-1">{item.label}</span>
              {count ? (
                <span className="min-w-5 rounded-full bg-red-500 px-1.5 py-0.5 text-center text-xs font-semibold leading-none text-white">
                  {count > 99 ? "99+" : count}
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
