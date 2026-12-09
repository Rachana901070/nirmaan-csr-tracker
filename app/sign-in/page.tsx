// Sign-in (Task 19b, E2). Email + password; accounts are created by an admin (no public sign-up).
// Already signed in? Straight to your home.
import { redirect } from "next/navigation";
import Link from "next/link";
import { getCurrentUser } from "@/lib/access";
import { isDemoMode } from "@/lib/demo-mode";
import { ROLE_HOME } from "@/lib/roles";
import { SignInForm } from "@/components/auth/sign-in-form";
import { HeaderIllustration, LeafMark, SidebarWaves } from "@/components/ui/decor";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function SignInPage() {
  const user = await getCurrentUser();
  if (user) redirect(ROLE_HOME[user.role]);
  const demo = isDemoMode();

  return (
    <main className="flex flex-1 bg-page">
      {/* Brand panel on wide screens, in the sidebar's colours. */}
      <div className="relative hidden w-[44%] max-w-xl overflow-hidden bg-gradient-to-b from-sidebar-from via-sidebar-to to-[#0b3b3a] p-10 text-white lg:flex lg:flex-col">
        <SidebarWaves />
        <div className="absolute -right-24 top-24 size-72 rounded-full bg-teal-300/10 blur-3xl" aria-hidden="true" />
        <div className="relative flex items-center gap-3">
          <LeafMark size={44} tone="dark" />
          <div className="leading-tight">
            <p className="text-lg font-semibold">Nirmaan CSR Portal</p>
            <p className="text-sm text-teal-50/80">Internal workspace</p>
          </div>
        </div>
        <div className="relative mt-auto space-y-3 pb-10">
          <h2 className="text-3xl font-bold leading-tight">Every milestone, recorded once, visible to everyone who needs it.</h2>
          <p className="max-w-md text-[15px] text-teal-50/85">
            Operations record progress from the field. Partnerships see it at once and turn it into donor updates.
          </p>
        </div>
      </div>

      <div className="relative isolate flex flex-1 items-start justify-center px-4 py-10 sm:items-center sm:py-16">
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 hidden h-48 overflow-hidden sm:block lg:hidden">
          <HeaderIllustration className="absolute bottom-0 right-0 aspect-[680/150] w-[min(680px,100%)]" />
        </div>
        <div className="w-full max-w-sm space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <LeafMark size={38} tone="light" />
            <span className="text-[15px] font-semibold text-slate-900">Nirmaan CSR Portal</span>
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Sign in</h1>
            <p className="text-sm text-slate-600">Use the work email your administrator set up for you.</p>
          </div>
          <div className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-card sm:p-6">
            <SignInForm />
          </div>
          <p className="text-xs text-slate-500">
            No account, or forgot your password? Ask your Nirmaan administrator. There is no public sign-up.
          </p>
          {demo && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-inset ring-amber-200">
              This is the demo.{" "}
              <Link href="/" className="font-medium underline underline-offset-4">Pick a demo person instead</Link>
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
