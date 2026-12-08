// Partnerships setup (plan T13, A14): create projects, assign the Operations Manager, link donors.
import { db } from "@/lib/db";
import { requirePageUser } from "@/lib/access";
import { formatDate } from "@/lib/freshness";
import { AppHeader } from "@/components/app-header";
import { NewProjectForm } from "@/components/setup/new-project-form";
import { LinkDonorForm } from "@/components/setup/link-donor-form";

export const dynamic = "force-dynamic";

export default async function ProjectsSetupPage() {
  const user = await requirePageUser("PARTNERSHIPS");
  const [projects, donors, opsManagers] = await Promise.all([
    db.project.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        operationsManager: { select: { name: true } },
        donors: { include: { donor: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } },
        _count: { select: { milestones: true } },
      },
    }),
    db.donor.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.user.findMany({ where: { role: "OPERATIONS_MANAGER" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  return (
    <>
      <AppHeader user={user} active="/partnerships/projects" />
      <main className="mx-auto w-full max-w-5xl space-y-5 px-4 py-5">
        <div>
          <h1 className="text-xl font-semibold">Projects</h1>
          <p className="text-sm text-muted-foreground">
            Partnerships sets up projects and donor links. The assigned Operations Manager then adds the milestones.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <div>
            <NewProjectForm opsManagers={opsManagers} />
          </div>
          <ul className="space-y-3">
            {projects.map((p) => {
              const linked = new Set(p.donors.map((d) => d.donor.id));
              return (
                <li key={p.id} className="space-y-2 rounded-xl border bg-white p-4">
                  <div>
                    <p className="font-semibold">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.programme} · {p.location} · {formatDate(p.startDate)} to {formatDate(p.endDate)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Operations Manager: {p.operationsManager.name} · {p._count.milestones} milestone{p._count.milestones === 1 ? "" : "s"}
                      {p._count.milestones === 0 ? " (the Operations Manager adds them)" : ""}
                    </p>
                  </div>
                  <p className="text-sm">
                    <span className="font-medium">Donors: </span>
                    {p.donors.length === 0
                      ? "none yet. A donor update can't include this project until a donor is linked."
                      : p.donors
                          .map((d) => `${d.donor.name} (${d.reportingFrequency === "MONTHLY" ? "monthly" : "quarterly"})`)
                          .join(", ")}
                  </p>
                  <LinkDonorForm projectId={p.id} donors={donors.filter((d) => !linked.has(d.id))} />
                </li>
              );
            })}
          </ul>
        </div>
      </main>
    </>
  );
}
