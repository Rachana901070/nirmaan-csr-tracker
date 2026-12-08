// Partnerships home placeholder (Tasks 9 to 11 build the real screens).
import { db } from "@/lib/db";
import { canSeeDonorContact, requirePageUser } from "@/lib/access";
import { AppHeader } from "@/components/app-header";

export default async function PartnershipsHome() {
  const user = await requirePageUser("PARTNERSHIPS");
  const donors = await db.donor.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, contactPerson: true, contactEmail: true, _count: { select: { projects: true } } },
  });
  const showContact = canSeeDonorContact(user);

  return (
    <>
      <AppHeader user={user} />
      <main className="mx-auto w-full max-w-5xl space-y-4 p-4">
        <h1 className="text-xl font-semibold">Donors</h1>
        <ul className="grid gap-2 sm:grid-cols-2">
          {donors.map((d) => (
            <li key={d.id} className="rounded-lg border p-3">
              <p className="font-medium">{d.name}</p>
              <p className="text-sm text-muted-foreground">
                {d._count.projects} funded project{d._count.projects === 1 ? "" : "s"}
                {showContact ? ` · ${d.contactPerson}, ${d.contactEmail}` : ""}
              </p>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          Placeholder: status view, donor updates and setup forms arrive in Tasks 9 to 13.
        </p>
      </main>
    </>
  );
}