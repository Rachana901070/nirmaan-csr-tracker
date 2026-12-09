"use client";

// Review actions for one donor update (T11): edit wording, approve, regenerate, export, mark as sent.
// A visual report (Partnerships refinements, R7) edits its introduction, each project's narrative and the chosen photos
// (R2); figures, statuses, tables and dates are never editable here. Older text reports keep the text editor.
// Every request carries the version this screen loaded; a 409 means another tab changed it (TC14).
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import type { DonorUpdateStatus } from "@/generated/prisma/enums";
import { AiPanel } from "./ai-panel";
import { IconCamera, IconChevronRight, IconPencil, IconSend } from "@/components/ui/icons";
import { MAX_PHOTOS_PER_PROJECT, type ReportPhoto } from "@/lib/donor-update/report-types";

export type ReportEditData = {
  intro: string;
  projects: { id: string; name: string; narrative: string; photoIds: string[] }[];
  photoOptions: Record<string, ReportPhoto[]>;
};

type Props = {
  id: string;
  status: DonorUpdateStatus;
  version: number;
  title: string;
  body: string;
  newerUpdates: number;
  defaultRecipient: string;
  aiEnabled: boolean;
  report?: ReportEditData;
};

export function ReviewPanel({ id, status, version, title: initialTitle, body: initialBody, newerUpdates, defaultRecipient, aiEnabled, report }: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const [intro, setIntro] = useState(report?.intro ?? "");
  const [narratives, setNarratives] = useState<Record<string, string>>(() => Object.fromEntries((report?.projects ?? []).map((p) => [p.id, p.narrative])));
  const [photos, setPhotos] = useState<Record<string, string[]>>(() => Object.fromEntries((report?.projects ?? []).map((p) => [p.id, p.photoIds])));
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

  const reportDirty =
    !!report &&
    (intro !== report.intro ||
      report.projects.some((p) => narratives[p.id] !== p.narrative || (photos[p.id] ?? []).join() !== p.photoIds.join()));
  const dirty = title !== initialTitle || (report ? reportDirty : body !== initialBody);

  function togglePhoto(projectId: string, photoId: string) {
    setPhotos((prev) => {
      const cur = prev[projectId] ?? [];
      if (cur.includes(photoId)) return { ...prev, [projectId]: cur.filter((x) => x !== photoId) };
      if (cur.length >= MAX_PHOTOS_PER_PROJECT) return prev;
      return { ...prev, [projectId]: [...cur, photoId] };
    });
  }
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
      const changes = data.projectChanges as { added: string[]; removed: string[] } | undefined;
      const changeText = changes && (changes.added.length || changes.removed.length)
        ? ` Projects added: ${changes.added.join(", ") || "none"}. Projects removed: ${changes.removed.join(", ") || "none"}.`
        : "";
      sessionStorage.setItem(
        flashKey,
        data.returnedToDraft ? "Saved. Because it was edited after approval, it is back in Draft and needs approving again." : okText + changeText,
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

      {!locked && report && (
        <section className="space-y-3 rounded-2xl border border-slate-200/70 bg-white shadow-card p-4" aria-label="Edit wording">
          <h2 className="flex items-center gap-2 font-semibold"><IconPencil size={18} className="text-brand" />Edit wording</h2>
          <p className="text-xs text-muted-foreground">
            Edit the wording and choose photos. Figures, statuses and tables come from the record and can&apos;t be edited here.
            {status === "APPROVED" && " Saving an edit returns this update to Draft."}
          </p>
          <label className="block text-xs font-medium text-slate-600">
            Title
            <input className={`mt-1 ${input}`} value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            Introduction
            <textarea className={`mt-1 ${input} min-h-24 leading-relaxed`} value={intro} maxLength={3000} onChange={(e) => setIntro(e.target.value)} />
          </label>
          <ul className="space-y-2">
            {report.projects.map((p) => {
              const options = report.photoOptions[p.id] ?? [];
              const chosen = photos[p.id] ?? [];
              return (
                <li key={p.id}>
                  <details className="group/ed rounded-xl border border-slate-200">
                    <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
                      <IconChevronRight size={14} aria-hidden="true" className="text-slate-400 transition-transform group-open/ed:rotate-90 motion-reduce:transition-none" />
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      {chosen.length > 0 && <span className="text-xs font-normal text-slate-500">{chosen.length} photo{chosen.length === 1 ? "" : "s"}</span>}
                    </summary>
                    <div className="space-y-3 border-t border-slate-100 px-3 py-3">
                      <label className="block text-xs font-medium text-slate-600">
                        Project narrative
                        <textarea className={`mt-1 ${input} min-h-24 leading-relaxed`} value={narratives[p.id] ?? ""} maxLength={3000}
                          onChange={(e) => setNarratives((prev) => ({ ...prev, [p.id]: e.target.value }))} />
                      </label>
                      <fieldset>
                        <legend className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                          <IconCamera size={14} /> Photos for the donor ({chosen.length} of up to {MAX_PHOTOS_PER_PROJECT})
                        </legend>
                        {options.length === 0 ? (
                          <p className="mt-1 text-xs text-slate-500">No consent-confirmed photos recorded for this project by the period end.</p>
                        ) : (
                          <ul className="mt-1 grid grid-cols-3 gap-2">
                            {options.map((ph) => {
                              const on = chosen.includes(ph.id);
                              const full = !on && chosen.length >= MAX_PHOTOS_PER_PROJECT;
                              return (
                                <li key={ph.id}>
                                  <label className={`block cursor-pointer rounded-lg border p-1 text-[11px] leading-snug ${on ? "border-brand ring-2 ring-brand/30" : "border-slate-200"} ${full ? "cursor-not-allowed opacity-50" : ""}`}>
                                    <input type="checkbox" className="sr-only" checked={on} disabled={full} onChange={() => togglePhoto(p.id, ph.id)} />
                                    {/* eslint-disable-next-line @next/next/no-img-element -- private photo from an authenticated route */}
                                    <img src={`/api/evidence/${ph.id}?size=thumb`} alt="" className="aspect-square w-full rounded object-cover" loading="lazy" />
                                    <span className="mt-1 line-clamp-2 block text-slate-600">{on ? "✓ " : ""}{ph.caption}</span>
                                  </label>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        <p className="mt-1 text-[11px] text-slate-500">Only photos the uploader confirmed consent for are offered. Nothing is shared until you choose it and approve the report.</p>
                      </fieldset>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
          <Button
            variant="outline"
            disabled={!dirty || busy !== null}
            onClick={() => call("save", `/api/donor-updates/${id}`, "PATCH", { title, intro, narratives, photos }, "Saved.")}
          >
            {busy === "save" ? "Saving…" : "Save changes"}
          </Button>
        </section>
      )}

      {!locked && !report && (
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
