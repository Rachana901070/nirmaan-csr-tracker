"use client";
// A "New project" style button that shows its form only when needed (Task 18c; restyled in 19a.2).
import { useState } from "react";
import { IconPlus, IconX } from "@/components/ui/icons";

export function Reveal({
  label,
  title,
  children,
  variant = "outline",
}: {
  label: string;
  title: string;
  children: React.ReactNode;
  variant?: "primary" | "outline";
}) {
  const [open, setOpen] = useState(false);
  const text = label.replace(/^\+\s*/, ""); // the icon already says "add"
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={false}
        className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-medium shadow-sm transition-colors ${
          variant === "primary"
            ? "bg-brand text-white hover:bg-brand-strong"
            : "border border-brand/40 bg-white text-brand-strong hover:bg-brand-soft"
        }`}
      >
        <IconPlus size={16} />
        {text}
      </button>
    );
  }
  return (
    <section aria-label={title} className="basis-full space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{title}</h2>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-expanded
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm text-slate-600 hover:bg-slate-100"
        >
          <IconX size={14} />
          Close
        </button>
      </div>
      {children}
    </section>
  );
}
