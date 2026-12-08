// Programme icon (Task 19a.2): one icon per programme area, chosen from words in the project's
// programme field (free text). Unknown programmes get a neutral folder, never a guess.
import {
  IconBook,
  IconBriefcase,
  IconDroplet,
  IconFolder,
  IconGraduationCap,
  IconHeartPulse,
  IconSprout,
  IconUsers,
} from "@/components/ui/icons";

const RULES: { words: RegExp; Icon: (p: { size?: number }) => React.ReactNode; tone: string }[] = [
  { words: /water|sanitation|wash|hygiene/i, Icon: IconDroplet, tone: "bg-gradient-to-br from-sky-50 to-cyan-100/70 text-sky-700" },
  { words: /health|medical|nutrition|hospital/i, Icon: IconHeartPulse, tone: "bg-gradient-to-br from-rose-50 to-pink-100/60 text-rose-700" },
  { words: /librar|reading|literacy/i, Icon: IconBook, tone: "bg-gradient-to-br from-teal-50 to-emerald-100/70 text-teal-700" },
  { words: /educat|school|learning/i, Icon: IconGraduationCap, tone: "bg-gradient-to-br from-teal-50 to-emerald-100/70 text-teal-700" },
  { words: /skill|livelihood|employ|vocation/i, Icon: IconBriefcase, tone: "bg-gradient-to-br from-emerald-50 to-teal-100/70 text-emerald-700" },
  { words: /environment|climate|agri|green|tree/i, Icon: IconSprout, tone: "bg-gradient-to-br from-lime-50 to-emerald-100/70 text-green-700" },
  { words: /women|community|gender|youth/i, Icon: IconUsers, tone: "bg-gradient-to-br from-teal-50 to-cyan-100/60 text-teal-700" },
];

export function programmeVisual(programme: string) {
  return RULES.find((r) => r.words.test(programme)) ?? { Icon: IconFolder, tone: "bg-gradient-to-br from-teal-50 to-teal-100/70 text-brand" };
}

export function ProgrammeIcon({ programme, size = "md" }: { programme: string; size?: "sm" | "md" | "lg" }) {
  const { Icon, tone } = programmeVisual(programme);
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
