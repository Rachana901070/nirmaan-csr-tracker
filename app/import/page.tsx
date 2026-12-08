// CSV import (S-4, A3): download the fixed template, upload, preview every row, then import all or nothing.
// The template follows the role (A14): Partnerships imports projects with donor links,
// an Operations Manager imports milestones for their own projects.
import Link from "next/link";
import { requirePageUser } from "@/lib/access";
import { AppHeader } from "@/components/app-header";
import { ImportForm } from "@/components/import/import-form";
import { importKindFor } from "@/lib/import/import";
import { TEMPLATES } from "@/lib/import/templates";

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
    <>
      <AppHeader user={user} active={user.role === "PARTNERSHIPS" ? "/partnerships/projects" : undefined} />
      <main className="mx-auto w-full max-w-2xl space-y-4 px-4 py-5">
        <Link href={back.href} className="inline-block py-1 text-sm underline underline-offset-4">
          ← {back.label}
        </Link>
        <div>
          <h1 className="text-xl font-semibold">Import from CSV</h1>
          <p className="text-sm text-muted-foreground">{t.label}. Every row is checked first; if any row has a problem, nothing is imported.</p>
        </div>

        <section aria-labelledby="step-template" className="space-y-2 rounded-xl border bg-white p-4">
          <h2 id="step-template" className="font-semibold">1. Fill in the template</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {t.help.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Columns: {t.columns.join(", ")}</p>
          <a href="/api/import/template" className="inline-block py-1 text-sm font-medium underline underline-offset-4">
            Download template ({t.fileName})
          </a>
        </section>

        <ImportForm kind={kind} doneHref={back.href} doneLabel={back.label} />
      </main>
    </>
  );
}
