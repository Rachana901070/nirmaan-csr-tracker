// Small shared pieces for the setup forms.
import type { FieldErrors } from "@/lib/validation";

export const inputClass =
  "mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm shadow-sm outline-none transition-colors focus:border-brand";

export function FieldError({ errors, name }: { errors: FieldErrors; name: string }) {
  const msg = errors[name]?.[0];
  return msg ? <p className="mt-1 text-sm text-red-700">{msg}</p> : null;
}

export function FormMessage({ kind, text }: { kind: "ok" | "warn" | "error"; text: string }) {
  const cls = kind === "ok" ? "bg-emerald-50 text-emerald-900" : kind === "warn" ? "bg-amber-50 text-amber-950" : "bg-red-50 text-red-800";
  return (
    <p role="status" className={`rounded-lg p-2 text-sm ${cls}`}>
      {text}
    </p>
  );
}
