"use client";
// Upload -> preview (every row checked, nothing saved) -> confirm (all rows or none).
import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { ImportKind } from "@/lib/import/templates";
import { filterSelectClass } from "@/components/ui/filter-box";

type RowError = { row: number; messages: string[] };
type Warning = { row: number; message: string };
type Plan =
  | { kind: "projects"; projects: { row: number; data: { name: string; startDate: string; endDate: string }; programLabel: string; operationsManagerName: string; donors: { name: string; reportingFrequency: string }[] }[] }
  | { kind: "milestones"; milestones: { row: number; projectName: string; title: string; plannedDueDate: string }[] };
type Check = { totalRows: number; fileError: string | null; rowErrors: RowError[]; warnings: Warning[]; plan: Plan | null };

const MAX_FILE_BYTES = 300_000;

type ProgramGroup = { vertical: string; programs: { id: string; name: string }[] };

export function ImportForm({ kind, doneHref, doneLabel, programs = [] }: { kind: ImportKind; doneHref: string; doneLabel: string; programs?: ProgramGroup[] }) {
  // D7: one program for every project row that leaves vertical and program blank (and for older templates).
  const [fileProgramId, setFileProgramId] = useState("");
  const [fileName, setFileName] = useState("");
  const [csv, setCsv] = useState("");
  const [check, setCheck] = useState<Check | null>(null);
  const [busy, setBusy] = useState<"" | "check" | "import">("");
  const [error, setError] = useState("");
  const [done, setDone] = useState<string>("");

  async function send(confirm: boolean, text = csv, programId = fileProgramId) {
    setBusy(confirm ? "import" : "check");
    setError("");
    try {
      const res = await fetch("/api/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ csv: text, confirm, kind, fileProgramId: programId || null }) });
      const body = await res.json().catch(() => ({}));
      if (body.check) setCheck(body.check);
      if (confirm && res.ok && body.ok) {
        const c = body.result.created;
        setDone(kind === "projects"
          ? `Imported ${c.projects} project${c.projects === 1 ? "" : "s"} and ${c.donorLinks} donor link${c.donorLinks === 1 ? "" : "s"}.`
          : `Imported ${c.milestones} milestone${c.milestones === 1 ? "" : "s"}.`);
        setCheck(null);
      } else if (!res.ok) {
        setError(body.error ?? "Something went wrong. Nothing was imported.");
      }
    } catch {
      setError("Couldn't reach the server. Nothing was imported. Check your connection and try again.");
    } finally {
      setBusy("");
    }
  }

  async function onFile(file: File | undefined) {
    setCheck(null);
    setDone("");
    setError("");
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setError("The file is too large. Import at most 500 rows at a time.");
      return;
    }
    const text = await file.text();
    setFileName(file.name);
    setCsv(text);
    await send(false, text);
  }

  const failed = check && (check.fileError || check.rowErrors.length > 0);
  const count = check?.plan ? (check.plan.kind === "projects" ? check.plan.projects.length : check.plan.milestones.length) : 0;

  return (
    <section aria-labelledby="step-upload" className="space-y-3 rounded-2xl border border-slate-200/70 bg-white shadow-card p-4">
      <h2 id="step-upload" className="flex items-center gap-2 font-semibold"><StepNo n={2} />Upload and check</h2>
      <label className="block text-sm">
        <span className="mb-1 block font-medium">CSV file</span>
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => onFile(e.target.files?.[0])}
          disabled={busy !== ""}
          className="block w-full text-sm file:mr-3 file:rounded-md file:border file:bg-slate-50 file:px-3 file:py-2"
        />
      </label>
      {kind === "projects" && programs.length > 0 && (
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Program for rows without one <span className="font-normal text-muted-foreground">(optional)</span></span>
          <span className="block rounded-lg border border-slate-200 bg-white">
            <select className={`${filterSelectClass} pt-2`} value={fileProgramId} disabled={busy !== ""}
              onChange={(e) => { setFileProgramId(e.target.value); if (csv) void send(false, csv, e.target.value); }}>
              <option value="">None: every row must fill in vertical and program</option>
              {programs.map((g) => (
                <optgroup key={g.vertical} label={g.vertical}>
                  {g.programs.map((p) => <option key={p.id} value={p.id}>{g.vertical} › {p.name}</option>)}
                </optgroup>
              ))}
            </select>
          </span>
          <span className="mt-1 block text-xs text-muted-foreground">Used for rows that leave vertical and program blank, and for files made with the older template.</span>
        </label>
      )}
      {busy === "check" && <p className="text-sm text-muted-foreground" role="status">Checking every row…</p>}
      {error && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}

      {done && (
        <div className="space-y-1 rounded-md bg-emerald-50 p-3 text-sm text-emerald-900" role="status">
          <p className="font-medium">{done}</p>
          <Link href={doneHref} className="underline underline-offset-4">Go to {doneLabel}</Link>
        </div>
      )}

      {check?.fileError && <p className="rounded-md bg-red-50 p-3 text-sm text-red-800" role="alert">{check.fileError}</p>}

      {check && check.rowErrors.length > 0 && (
        <div className="space-y-2" role="alert">
          <p className="text-sm font-medium text-red-800">
            {check.rowErrors.length} of {check.totalRows} row{check.totalRows === 1 ? "" : "s"} need fixing. Nothing will be imported until every row passes.
          </p>
          <ul className="space-y-2">
            {check.rowErrors.map((r) => (
              <li key={r.row} className="rounded-md border-l-4 border-red-600 bg-red-50 p-2 text-sm">
                <p className="font-medium">Row {r.row}</p>
                <ul className="list-disc pl-5">
                  {r.messages.map((m) => (
                    <li key={m} className="break-words">{m}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Row numbers match your spreadsheet: row 1 is the header. Fix the file and choose it again.</p>
        </div>
      )}

      {check?.plan && !failed && (
        <div className="space-y-3">
          <p className="text-sm font-medium text-emerald-900">All {check.totalRows} rows passed. Check the preview, then import.</p>
          <ul className="divide-y rounded-md border text-sm">
            {check.plan.kind === "projects"
              ? check.plan.projects.map((p) => (
                  <li key={p.row} className="p-2">
                    <p className="font-medium break-words">{p.data.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.programLabel} · {p.data.startDate} to {p.data.endDate} · {p.operationsManagerName} · {p.donors.length ? p.donors.map((d) => d.name).join(", ") : "no donor yet"}
                    </p>
                  </li>
                ))
              : check.plan.milestones.map((m) => (
                  <li key={m.row} className="p-2">
                    <p className="font-medium break-words">{m.title}</p>
                    <p className="text-xs text-muted-foreground">{m.projectName} · due {m.plannedDueDate}</p>
                  </li>
                ))}
          </ul>
          {check.warnings.length > 0 && (
            <ul className="space-y-1 text-sm">
              {check.warnings.map((w) => (
                <li key={w.row} className="rounded-md bg-amber-50 p-2 text-amber-900">Row {w.row}: {w.message}</li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted-foreground break-words">From {fileName}</p>
          <Button size="lg" onClick={() => send(true)} disabled={busy !== ""} className="h-12 w-full text-base sm:w-auto">
            {busy === "import" ? "Importing…" : `Import ${count} ${kind === "projects" ? (count === 1 ? "project" : "projects") : count === 1 ? "milestone" : "milestones"}`}
          </Button>
        </div>
      )}
    </section>
  );
}

function StepNo({ n }: { n: number }) {
  return (
    <span className="flex size-6 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white" aria-hidden="true">
      {n}
    </span>
  );
}
