"use client";
// Footer of a project card with a "…" button that opens the card's management panel (Task 19a.2).
// The panel holds the Task 12 / 18b actions. State survives the page refresh after a save.
import { useState } from "react";

export function CardMenu({ footer, label, children }: { footer: React.ReactNode; label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = `manage-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <>
      <div className="flex items-center gap-2 border-t border-slate-100 px-4 py-3">
        <div className="min-w-0 flex-1">{footer}</div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={id}
          className={`inline-flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
            open ? "bg-brand-soft text-brand-strong" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          }`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="12" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="19" cy="12" r="1.8" />
          </svg>
          <span className="sr-only">{open ? `Close options for ${label}` : `Manage ${label}`}</span>
        </button>
      </div>
      {open && (
        <div id={id} className="border-t border-slate-100 bg-slate-50/50">
          {children}
        </div>
      )}
    </>
  );
}
