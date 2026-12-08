"use client";

// Review actions for one donor update (T11): edit wording, approve, regenerate, export, mark as sent.
// Every request carries the version this screen loaded; a 409 means another tab changed it (TC14).
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { DonorUpdateStatus } from "@/generated/prisma/enums";
import { AiPanel } from "./ai-panel";
import { IconPencil, IconSend } from "@/components/ui/icons";

type Props = {
  id: string;
  status: DonorUpdateStatus;
  version: number;
  title: string;
  body: string;
  newerUpdates: number;
  defaultRecipient: string;
  aiEnabled: boolean;
};

export function ReviewPanel({ id, status, version, title: initialTitle, body: initialBody, newerUpdates, defaultRecipient, aiEnabled }: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const [sentTo, setSentTo] = useState(defaultRecipient);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "conflict" | "ok"; text: string } | null>(null);

  // The page reloads its data after each change (and this panel remounts), so a success message is
  // handed over through sessionStorage and shown once.
  const flashKey = `donor-update-flash-${id}`;
  useEffect(() => {
    const text = sessionStorage.getItem(flashKey);
    if (text) {
      sessionStorage.removeItem(flashKey);
      setMessage({ kind: "ok", text }); // eslint-disable-line react-hooks/set-state-in-effect
    }
  }, [flashKey, version]);

  const dirty = title !== initialTitle || body !== initialBody;
  const locked = status === "SENT";

  async function call(action: string, url: string, method: "POST" | "PATCH", payload: object, okText: string) {
    setBusy(action);
    setMessage(null);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version, ...payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ kind: res.status === 409 ? "conflict" : "error", text: data.error ?? "Something went wrong." });
        return;
      }
      sessionStorage.setItem(
        flashKey,
        data.returnedToDraft ? "Saved. Because it was edited after approval, it is back in Draft and needs approving again." : okText,
      );
      router.refresh(); // reload the page data, including the new version
    } catch {
      setMessage({ kind: "error", text: "No connection. Your edits are still here; try again." });
    } finally {
      setBusy(null);
    }
  }

  const input = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm outline-none transition-colors focus:border-brand";

  return (
    <div className="space-y-4">
      {newerUpdates > 0 && !locked && (
        <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-medium">
            {newerUpdates} newer progress update{newerUpdates === 1 ? " has" : "s have"} been recorded since this draft was built.
          </p>
          <p className="mt-1 text-xs">Regenerate to include them. This replaces the text below and returns the update to Draft.</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            disabled={busy !== null}
            onClick={() => call("regenerate", `/api/donor-updates/${id}/regenerate`, "POST", {}, "Rebuilt from the latest record.")}
          >
            {busy === "regenerate" ? "Rebuilding…" : "Regenerate from latest record"}
          </Button>
        </div>
      )}

      {message && (
        <div
          role="alert"
          className={`rounded-lg p-3 text-sm ${
            message.kind === "ok" ? "bg-emerald-50 text-emerald-900" : message.kind === "conflict" ? "bg-amber-50 text-amber-950" : "bg-red-50 text-red-800"
          }`}
        >
          {message.text}
          {message.kind === "conflict" && (
            <button type="button" className="ml-2 underline" onClick={() => window.location.reload()}>
              Reload
            </button>
          )}
        </div>
      )}

      {!locked && <AiPanel id={id} version={version} status={status} enabled={aiEnabled} dirty={dirty} />}

      {!locked && (
        <section className="space-y-2 rounded-2xl border border-slate-200/70 bg-white shadow-card p-4" aria-label="Edit wording">
          <h2 className="flex items-center gap-2 font-semibold"><IconPencil size={18} className="text-brand" />Edit wording</h2>
          <p className="text-xs text-muted-foreground">
            Change the wording only. If a fact is wrong, ask the Operations Manager to record a correction, then regenerate.
            {status === "APPROVED" && " Saving an edit returns this update to Draft."}
          </p>
          <input className={input} value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Title" />
          <textarea
            className={`${input} min-h-72 font-mono text-[13px] leading-relaxed`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            aria-label="Update text"
          />
          <p className="text-xs text-muted-foreground">Formatting: “## ” starts a section, “### ” a project, “- ” a bullet.</p>
          <Button
            variant="outline"
            disabled={!dirty || busy !== null}
            onClick={() => call("save", `/api/donor-updates/${id}`, "PATCH", { title, body }, "Saved.")}
          >
            {busy === "save" ? "Saving…" : "Save changes"}
          </Button>
        </section>
      )}

      <section className="space-y-3 rounded-2xl border border-slate-200/70 bg-white shadow-card p-4" aria-label="Approve and send">
        <h2 className="flex items-center gap-2 font-semibold"><IconSend size={18} className="text-brand" />Approve and send</h2>

        {(status === "DRAFT" || status === "REVIEWED") && (
          <>
            <p className="text-sm">Read it through, then approve. Only approved updates can be exported.</p>
            <Button
              className="w-full"
              disabled={dirty || busy !== null}
              onClick={() => call("approve", `/api/donor-updates/${id}/approve`, "POST", {}, "Approved. You can export it now.")}
            >
              {busy === "approve" ? "Approving…" : dirty ? "Save your edits before approving" : "Approve"}
            </Button>
          </>
        )}

        {(status === "APPROVED" || status === "SENT") && (
          <Link
            href={`/donor-updates/${id}/print`}
            target="_blank"
            className="block w-full rounded-xl border border-brand bg-white px-4 py-2 text-center text-sm font-medium text-brand-strong transition-colors hover:bg-brand-soft"
          >
            Open export page (print, PDF or copy)
          </Link>
        )}

        {status === "APPROVED" && (
          <div className="space-y-2 border-t pt-3">
            <p className="text-sm">After you have emailed it from your own address, record it here.</p>
            <label className="block text-xs font-medium">
              Sent to
              <input type="email" className={`mt-1 ${input}`} value={sentTo} onChange={(e) => setSentTo(e.target.value)} />
            </label>
            <Button
              className="w-full"
              disabled={busy !== null}
              onClick={() => call("sent", `/api/donor-updates/${id}/mark-sent`, "POST", { sentTo }, "Marked as sent.")}
            >
              {busy === "sent" ? "Saving…" : "Mark as sent"}
            </Button>
          </div>
        )}

        {status === "SENT" && <p className="text-sm text-muted-foreground">Sent. This update is now locked; corrections go in a new donor update.</p>}
      </section>
    </div>
  );
}
