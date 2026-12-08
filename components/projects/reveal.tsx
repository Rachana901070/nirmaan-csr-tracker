"use client";
// A "+ New project" style button that shows its form only when needed (Task 18c).
import { useState } from "react";

export function Reveal({ label, title, children }: { label: string; title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-expanded={false}
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50">
        {label}
      </button>
    );
  }
  return (
    <section aria-label={title} className="basis-full space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{title}</h2>
        <button type="button" onClick={() => setOpen(false)} aria-expanded className="py-1 text-sm underline underline-offset-4">
          Close
        </button>
      </div>
      {children}
    </section>
  );
}
