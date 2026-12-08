"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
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
      const res = await fetch("/api/role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not switch role.");
      router.push(data.home);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not switch role.");
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {ROLE_ORDER.map((role) => {
        const people = users.filter((u) => u.role === role);
        if (people.length === 0) return null;
        return (
          <section key={role} className="space-y-2">
            <h2 className="text-sm font-semibold">{ROLE_LABELS[role]}</h2>
            <div className="space-y-2">
              {people.map((u) => (
                <Button
                  key={u.id}
                  variant={u.id === currentUserId ? "default" : "outline"}
                  className="h-auto w-full flex-col items-start gap-0.5 whitespace-normal px-4 py-3 text-left"
                  disabled={pendingId !== null}
                  onClick={() => pick(u.id)}
                >
                  <span className="font-medium">
                    {u.name}
                    {pendingId === u.id ? " …" : ""}
                  </span>
                  <span className="text-xs font-normal opacity-70">{u.detail}</span>
                </Button>
              ))}
            </div>
          </section>
        );
      })}
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}