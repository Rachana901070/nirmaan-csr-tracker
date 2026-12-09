"use client";
// Role picker (D5, restyled in 19a.2): one card per team, with its people. Shown only in demo mode (Task 19b): each tap signs in as that person with a real session.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Avatar } from "@/components/ui/avatar";
import { displayName } from "@/components/shell/nav-config";
import { IconChevronRight, IconEye, IconListChecks, IconUsers } from "@/components/ui/icons";
import { ROLE_LABELS, ROLE_ORDER } from "@/lib/roles";
import type { Role } from "@/generated/prisma/enums";

type PickerUser = { id: string; name: string; role: Role; detail: string };

export function RolePicker({ users, currentUserId }: { users: PickerUser[]; currentUserId?: string }) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick(userId: string) {
    setPendingId(userId);
    setError(null);
    try {
      const res = await fetch("/api/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not sign in.");
      router.push(data.home);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign in.");
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        {ROLE_ORDER.map((role) => {
          const people = users.filter((u) => u.role === role);
          if (people.length === 0) return null;
          const team = TEAM[role];
          return (
            <section key={role} className="flex flex-col rounded-2xl border border-slate-200/70 bg-white p-4 shadow-card" aria-labelledby={`role-${role}`}>
              <div className="flex items-start gap-3">
                <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-white ${team.chip}`} aria-hidden="true">
                  {team.icon}
                </span>
                <div className="min-w-0">
                  <h2 id={`role-${role}`} className="font-semibold text-slate-900">
                    {ROLE_LABELS[role]}
                  </h2>
                  <p className="text-xs text-slate-600">{team.purpose}</p>
                </div>
              </div>
              <div className="mt-4 space-y-2">
                {people.map((u) => {
                  const current = u.id === currentUserId;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      disabled={pendingId !== null}
                      onClick={() => pick(u.id)}
                      aria-current={current ? "true" : undefined}
                      className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition duration-150 disabled:opacity-60 ${
                        current ? "border-brand bg-brand-soft" : "border-slate-200 hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-card"
                      }`}
                    >
                      <Avatar name={u.name} size="md" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-slate-900">
                          {displayName(u.name)}
                          {pendingId === u.id ? " …" : ""}
                        </span>
                        <span className="block text-xs text-slate-500">{u.detail}</span>
                      </span>
                      <IconChevronRight size={16} className="shrink-0 text-slate-400" />
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

const TEAM: Record<Role, { icon: React.ReactNode; chip: string; purpose: string }> = {
  OPERATIONS_MANAGER: { icon: <IconListChecks size={20} />, chip: "bg-team-ops", purpose: "Record progress once; see what is due." },
  PARTNERSHIPS: { icon: <IconUsers size={20} />, chip: "bg-team-partnerships", purpose: "Projects, donors and donor updates." },
  VIEWER: { icon: <IconEye size={20} />, chip: "bg-team-leadership", purpose: "Read-only view of every project." },
};
