// A number with its label (Task 19a). Every figure says whether it is recorded (counted straight from
// saved entries) or calculated (derived by a rule), and a calculated one must show its formula.
// With href, the whole card links to the records behind the number.
import Link from "next/link";

type Common = { label: string; value: React.ReactNode; hint?: React.ReactNode; href?: string; tone?: "default" | "attention" };
type Props = Common & ({ kind: "recorded"; formula?: never } | { kind: "calculated"; formula: string });

export function StatCard(props: Props) {
  const { label, value, hint, href, tone = "default", kind } = props;
  const body = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <span
          className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${
            kind === "calculated" ? "bg-violet-50 text-violet-800" : "bg-slate-100 text-slate-600"
          }`}
          title={kind === "calculated" ? props.formula : "Counted from saved entries"}
        >
          {kind === "calculated" ? "Calculated" : "Recorded"}
        </span>
      </span>
      <span className={`block text-2xl font-semibold tabular-nums ${tone === "attention" ? "text-red-700" : ""}`}>{value}</span>
      {kind === "calculated" && <span className="block text-xs text-muted-foreground">{props.formula}</span>}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </>
  );
  const cls = "block space-y-1 rounded-xl border bg-white p-4";
  return href ? (
    <Link href={href} className={`${cls} transition-colors hover:border-brand hover:bg-brand-soft/40`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
