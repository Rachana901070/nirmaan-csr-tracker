// Status pill used on every screen that shows a milestone status (Ops home, status view, review).
// Always shows the word, never colour alone, so it reads in sunlight and for colour-blind users.
import type { MilestoneStatus } from "@/generated/prisma/enums";
import { STATUS_LABELS } from "@/lib/validation/common";

const STYLES: Record<MilestoneStatus | "NO_UPDATE", string> = {
  NOT_STARTED: "bg-slate-100 text-slate-700 ring-slate-300",
  ON_TRACK: "bg-emerald-50 text-emerald-800 ring-emerald-300",
  AT_RISK: "bg-amber-50 text-amber-900 ring-amber-300",
  DELAYED: "bg-red-50 text-red-800 ring-red-300",
  COMPLETED: "bg-sky-50 text-sky-800 ring-sky-300",
  NO_UPDATE: "bg-white text-slate-600 ring-slate-300",
};

export function StatusBadge({ status }: { status: MilestoneStatus | null }) {
  const key = status ?? "NO_UPDATE";
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-meta font-medium ring-1 ring-inset ${STYLES[key]}`}
    >
      {status ? STATUS_LABELS[status] : "No update yet"}
    </span>
  );
}
