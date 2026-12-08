"use client";
// Shown when a page fails to load (Task 19a). No technical detail on screen: the reference number
// (Next.js digest) matches the server log, so the error can be traced without exposing internals.
import { useEffect } from "react";
import Link from "next/link";
import { Notice } from "@/components/ui/notice";
import { StandalonePage } from "@/components/ui/standalone-page";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <StandalonePage>
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <Notice tone="error" title="This page couldn't load.">
        Nothing you saved earlier is lost. Try again; if it keeps happening, the database may be waking up, so wait a few
        seconds.
        {error.digest && <span className="mt-1 block text-xs">Reference: {error.digest}</span>}
      </Notice>
      <div className="flex gap-3">
        <button type="button" onClick={reset} className="rounded-xl bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong">
          Try again
        </button>
        <Link href="/" className="rounded-xl border bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50">
          Go to start
        </Link>
      </div>
    </StandalonePage>
  );
}
