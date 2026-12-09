// One message style for the whole app (Task 19a): success, warning, error and info.
// Icon plus words, never colour alone. Success and info are announced politely; errors assertively.
import { IconAlertCircle, IconAlertTriangle, IconCheckCircle, IconInfo } from "@/components/ui/icons";

const TONES = {
  success: { box: "border-emerald-200 bg-emerald-50 text-emerald-950", icon: IconCheckCircle, iconClass: "text-emerald-700", role: "status" },
  info: { box: "border-sky-200 bg-sky-50 text-sky-950", icon: IconInfo, iconClass: "text-sky-700", role: "status" },
  warning: { box: "border-amber-200 bg-amber-50 text-amber-950", icon: IconAlertTriangle, iconClass: "text-amber-700", role: "status" },
  error: { box: "border-red-200 bg-red-50 text-red-950", icon: IconAlertCircle, iconClass: "text-red-700", role: "alert" },
} as const;

export type NoticeTone = keyof typeof TONES;

export function Notice({
  tone = "info",
  title,
  children,
  className = "",
}: {
  tone?: NoticeTone;
  title?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  const t = TONES[tone];
  const Icon = t.icon;
  return (
    <div role={t.role} className={`flex gap-2.5 rounded-xl border p-3 text-sm ${t.box} ${className}`}>
      <Icon size={18} className={`mt-px shrink-0 ${t.iconClass}`} />
      <div className="min-w-0 space-y-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={title ? "text-[13px] lg:text-meta" : ""}>{children}</div>}
      </div>
    </div>
  );
}
