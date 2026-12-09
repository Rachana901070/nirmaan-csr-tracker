"use client";
// Ends the session on the server (the cookie is cleared and the session row deleted), then goes to the start page.
// In demo mode it's labelled "Switch person" and lands on the demo picker; otherwise "Sign out" and the sign-in page.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { IconUsers, IconLogOut } from "@/components/ui/icons";

export function SignOutButton({ demo, tone }: { demo: boolean; tone: "dark" | "light" }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await authClient.signOut().catch(() => null);
        router.push("/");
        router.refresh();
      }}
      className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3 font-medium transition-colors disabled:opacity-60 ${
        tone === "dark" ? "border-white/40 py-2.5 text-base text-white hover:bg-white/10" : "border-slate-300 bg-white py-2 text-sm text-slate-700 hover:bg-slate-50"
      }`}
    >
      {demo ? <IconUsers size={18} /> : <IconLogOut size={18} />}
      {pending ? "Signing out…" : demo ? "Switch person" : "Sign out"}
    </button>
  );
}
