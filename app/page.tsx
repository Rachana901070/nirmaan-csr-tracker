// Start page (Task 19b, P3). Demo mode: the demo picker, where each tap signs in as a seeded person.
// Production: straight to sign-in, or to your home if you're already signed in.
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/access";
import Link from "next/link";
import { redirect } from "next/navigation";
import { RolePicker } from "@/components/role-picker";
import { isDemoMode } from "@/lib/demo-mode";
import { ROLE_HOME } from "@/lib/roles";
import { LeafMark, SidebarWaves } from "@/components/ui/decor";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (!isDemoMode()) {
    const user = await getCurrentUser();
    redirect(user ? ROLE_HOME[user.role] : "/sign-in");
  }
  const [users, current] = await Promise.all([
    db.user.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true, managedProjects: { select: { name: true }, orderBy: { name: "asc" } } },
    }),
    getCurrentUser(),
  ]);

  const pickerUsers = users.map((u) => ({
    id: u.id,
    name: u.name,
    role: u.role,
    detail:
      u.role === "OPERATIONS_MANAGER"
        ? u.managedProjects.map((p) => p.name).join(" · ") || "No projects assigned"
        : u.role === "PARTNERSHIPS"
          ? "Projects, donors and donor updates"
          : "Read-only view of all projects",
  }));

  return (
    <main className="relative isolate flex-1 bg-page">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-80 overflow-hidden bg-gradient-to-br from-sidebar-from via-sidebar-to to-[#0b3b3a]">
        <SidebarWaves />
        <div className="absolute -right-24 -top-24 size-80 rounded-full bg-teal-300/10 blur-3xl" />
      </div>
      <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:py-12">
        <div className="flex items-center gap-3 text-white">
          <span className="shrink-0 drop-shadow-sm" aria-hidden="true">
            <LeafMark size={42} tone="dark" />
          </span>
          <div className="leading-tight">
            <p className="font-semibold">Nirmaan CSR Portal</p>
            <p className="text-xs text-teal-100/80">Secure internal workspace for Operations and Partnerships</p>
          </div>
        </div>
        <div className="space-y-2 text-white">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Who are you today?</h1>
          <p className="max-w-2xl text-sm text-teal-50/90">
            Demo build with fictional data. Pick a person to sign in as them and see the portal as their role.
          </p>
        </div>
        {pickerUsers.length === 0 ? (
          <p className="rounded-2xl bg-white p-4 text-sm shadow-card">
            No people found. Run <code>npm run db:seed</code> first.
          </p>
        ) : (
          <RolePicker users={pickerUsers} currentUserId={current?.id} />
        )}
        <p className="text-sm text-slate-600">
          Have a staff account?{" "}
          <Link href="/sign-in" className="font-medium text-brand-strong underline underline-offset-4">Sign in with email</Link>
        </p>
        <p className="text-xs text-muted-foreground">Build {process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local"}</p>
      </div>
    </main>
  );
}
