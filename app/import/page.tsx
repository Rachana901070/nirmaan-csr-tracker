// CSV import (S-4, A3): download the fixed template, upload, preview every row, then import all or nothing.
// Only Partnerships import (decision ms-2). They pick a template: projects with donor links, or milestones for
// existing projects. Operations Managers no longer define milestones, so they are sent back to their home.
import { getHierarchy, selectableHierarchy } from "@/lib/hierarchy/hierarchy";
import Link from "next/link";
import { requirePageUser } from "@/lib/access";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { IconFileText, IconUpload } from "@/components/ui/icons";
import { ImportForm } from "@/components/import/import-form";
import { importKindFor } from "@/lib/import/import";
import { TEMPLATES } from "@/lib/import/templates";

export const metadata = { title: "Import from CSV" };

export const dynamic = "force-dynamic";

const BACK = { href: "/partnerships/projects", label: "Projects" } as const;
const KINDS = [
  { kind: "projects", label: "Projects" },
  { kind: "milestones", label: "Milestones" },
] as const;

export default async function ImportPage({ searchParams }: PageProps<"/import">) {
  const user = await requirePageUser("PARTNERSHIPS");
  const kind = importKindFor(user, (await searchParams).kind);
  const t = TEMPLATES[kind];
  const back = BACK;

  return (
    <AppShell user={user} width="narrow">
      <div className="space-y-4">
        <PageHeader
          icon={<IconUpload size={22} />}
          title="Import from CSV"
          description={`${t.label}. Every row is checked first; if any row has a problem, nothing is imported.`}
        />

        <nav aria-label="What to import" className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          {KINDS.map((k) => (
            <Link
              key={k.kind}
              href={`/import?kind=${k.kind}`}
              aria-current={k.kind === kind ? "page" : undefined}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${k.kind === kind ? "bg-brand text-white" : "text-slate-700 hover:bg-slate-50"}`}
            >
              {k.label}
            </Link>
          ))}
        </nav>

        <section aria-labelledby="step-template" className="space-y-2 rounded-2xl border border-slate-200/70 bg-white shadow-card p-4">
          <h2 id="step-template" className="flex items-center gap-2 font-semibold">
            <span className="flex size-6 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white" aria-hidden="true">1</span>
            Fill in the template
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {t.help.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Columns: {t.columns.join(", ")}</p>
          <a href={`/api/import/template?kind=${kind}`} className="inline-flex items-center gap-1.5 rounded-xl border border-brand/40 bg-white px-3 py-2 text-sm font-medium text-brand-strong shadow-sm transition-colors hover:bg-brand-soft">
            <IconFileText size={16} />
            Download template ({t.fileName})
          </a>
        </section>

        <ImportForm key={kind} kind={kind} doneHref={back.href} doneLabel={back.label}
          programs={selectableHierarchy(await getHierarchy()).map((v) => ({ vertical: v.name, programs: v.programs.map((p) => ({ id: p.id, name: p.name })) }))} />
      </div>
    </AppShell>
  );
}
