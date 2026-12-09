// CSV import (S-4, A3): download the fixed template, upload, preview every row, then import all or nothing.
// The template follows the role (A14): Partnerships imports projects with donor links,
// an Operations Manager imports milestones for their own projects.
import { requirePageUser } from "@/lib/access";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { IconFileText, IconUpload } from "@/components/ui/icons";
import { ImportForm } from "@/components/import/import-form";
import { importKindFor } from "@/lib/import/import";
import { TEMPLATES } from "@/lib/import/templates";

export const metadata = { title: "Import from CSV" };

export const dynamic = "force-dynamic";

const BACK = {
  OPERATIONS_MANAGER: { href: "/ops", label: "My milestones" },
  PARTNERSHIPS: { href: "/partnerships/projects", label: "Projects" },
} as const;

export default async function ImportPage() {
  const user = await requirePageUser("PARTNERSHIPS", "OPERATIONS_MANAGER");
  const kind = importKindFor(user);
  const t = TEMPLATES[kind];
  const back = BACK[user.role as keyof typeof BACK];

  return (
    <AppShell user={user} width="narrow">
      <div className="space-y-4">
        <PageHeader
          icon={<IconUpload size={22} />}
          title="Import from CSV"
          description={`${t.label}. Every row is checked first; if any row has a problem, nothing is imported.`}
        />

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
          <a href="/api/import/template" className="inline-flex items-center gap-1.5 rounded-xl border border-brand/40 bg-white px-3 py-2 text-sm font-medium text-brand-strong shadow-sm transition-colors hover:bg-brand-soft">
            <IconFileText size={16} />
            Download template ({t.fileName})
          </a>
        </section>

        <ImportForm kind={kind} doneHref={back.href} doneLabel={back.label} />
      </div>
    </AppShell>
  );
}
