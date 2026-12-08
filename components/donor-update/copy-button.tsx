"use client";

import { useState } from "react";

// Copies the approved update as plain text, ready to paste into an email (A2).
export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="rounded-lg border border-slate-900 px-4 py-2 text-sm font-medium"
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

export function PrintButton() {
  return (
    <button type="button" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white" onClick={() => window.print()}>
      Print or save as PDF
    </button>
  );
}
