"use client";
// Email + password form. One generic error for a wrong email or password, so the form never
// reveals which accounts exist. Too many attempts get a "wait a minute" message (rate limit in lib/auth.ts).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { ROLE_HOME } from "@/lib/roles";
import type { Role } from "@/generated/prisma/enums";
import { IconLock, IconMail } from "@/components/ui/icons";

const field =
  "h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand focus:ring-2 focus:ring-brand/20";

export function SignInForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    if (!email || !password) {
      setError("Enter your email and password.");
      return;
    }
    setPending(true);
    setError(null);
    const { data, error: err } = await authClient.signIn.email({ email, password });
    if (err) {
      setPending(false);
      setError(err.status === 429 ? "Too many attempts. Wait a minute, then try again." : "That email and password don't match an account.");
      return;
    }
    const role = (data?.user as { role?: Role } | undefined)?.role;
    router.push(role && role in ROLE_HOME ? ROLE_HOME[role] : "/");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-slate-700">Work email</span>
        <span className="relative block">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"><IconMail size={17} /></span>
          <input name="email" type="email" autoComplete="username" required className={field} placeholder="name@organisation.org" />
        </span>
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-slate-700">Password</span>
        <span className="relative block">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"><IconLock size={17} /></span>
          <input name="password" type="password" autoComplete="current-password" required className={field} />
        </span>
      </label>
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-inset ring-red-200">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="h-11 w-full rounded-xl bg-brand text-sm font-semibold text-white shadow-sm transition hover:bg-brand-strong disabled:opacity-60"
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
