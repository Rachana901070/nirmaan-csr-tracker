// Vertical icon (verticals plan, D2): one fixed icon and tint per vertical, chosen by the vertical's slug.
// Replaces the old guess from words in the free-text programme field. Unknown verticals get a neutral folder.
import {
  IconAccessibility,
  IconBriefcase,
  IconDroplet,
  IconFolder,
  IconGraduationCap,
  IconHeartPulse,
  IconHome,
  IconSprout,
  IconUsers,
} from "@/components/ui/icons";

type Visual = { Icon: (p: { size?: number }) => React.ReactNode; tone: string };

const BY_VERTICAL: Record<string, Visual> = {
  education: { Icon: IconGraduationCap, tone: "bg-gradient-to-br from-teal-50 to-emerald-100/70 text-teal-700" },
  healthcare: { Icon: IconHeartPulse, tone: "bg-gradient-to-br from-rose-50 to-pink-100/60 text-rose-700" },
  "skill-development": { Icon: IconBriefcase, tone: "bg-gradient-to-br from-emerald-50 to-teal-100/70 text-emerald-700" },
  "women-empowerment": { Icon: IconUsers, tone: "bg-gradient-to-br from-violet-50 to-fuchsia-100/50 text-violet-700" },
  "environment-and-sustainability": { Icon: IconSprout, tone: "bg-gradient-to-br from-lime-50 to-emerald-100/70 text-green-700" },
  "water-and-sanitation": { Icon: IconDroplet, tone: "bg-gradient-to-br from-sky-50 to-cyan-100/70 text-sky-700" },
  "rural-development": { Icon: IconHome, tone: "bg-gradient-to-br from-amber-50 to-orange-100/50 text-amber-800" },
  "disability-and-inclusion": { Icon: IconAccessibility, tone: "bg-gradient-to-br from-indigo-50 to-blue-100/60 text-indigo-700" },
};
const FALLBACK: Visual = { Icon: IconFolder, tone: "bg-gradient-to-br from-teal-50 to-teal-100/70 text-brand" };

export function verticalVisual(verticalSlug: string | null | undefined): Visual {
  return (verticalSlug && BY_VERTICAL[verticalSlug]) || FALLBACK;
}

export function VerticalIcon({ vertical, size = "md" }: { vertical: string | null | undefined; size?: "sm" | "md" | "lg" }) {
  const { Icon, tone } = verticalVisual(vertical);
  return (
    <span
      className={`flex shrink-0 items-center justify-center ring-1 ring-inset ring-black/[0.03] ${tone} ${
        size === "lg" ? "size-16 rounded-2xl" : size === "md" ? "size-11 rounded-xl" : "size-9 rounded-xl"
      }`}
      aria-hidden="true"
    >
      <Icon size={size === "lg" ? 30 : size === "md" ? 22 : 18} />
    </span>
  );
}
