// Small shared pieces for the setup forms.
import type { FieldErrors } from "@/lib/validation";

export const inputClass =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900";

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
