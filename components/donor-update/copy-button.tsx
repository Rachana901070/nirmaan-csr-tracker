"use client";

import { useState } from "react";

// Copies the approved update as plain text, ready to paste into an email (A2).
export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="rounded-xl border border-brand bg-white px-4 py-2 text-sm font-medium text-brand-strong transition-colors hover:bg-brand-soft"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? "Copied ✓" : "Copy text"}
    </button>
  );
}

export function PrintButton({ label = "Print or save as PDF" }: { label?: string }) {
  return (
    <button type="button" className="rounded-xl bg-brand px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-strong" onClick={() => window.print()}>
      {label}
    </button>
  );
}
