// The portal's front door (portal refinements, section 1): the Nirmaan logo, the portal name, a short welcome and the
// email sign-in form come first. Demo access, only when DEMO_MODE=true, sits below as a folded "Explore demo workspace"
// section: at the bottom of the screen on desktop, and below the form on phones (scroll to reach it).
// Sign-in uses the existing Better Auth form; nothing about authentication changes here.
import { BrandMark } from "@/components/brand/brand-mark";
import { SignInForm } from "@/components/auth/sign-in-form";
import { RolePicker } from "@/components/role-picker";
import { IconChevronDown, IconSparkles } from "@/components/ui/icons";
import type { Role } from "@/generated/prisma/enums";

export type DemoPerson = { id: string; name: string; role: Role; detail: string };

/** The logo's four programme colours, as a thin bar: a quiet link to the Nirmaan brand. */
function BrandStripe({ className = "" }: { className?: string }) {
  return (
    <div className={`flex h-1 overflow-hidden ${className}`} aria-hidden="true">
      <span className="flex-1 bg-[#003c7a]" /><span className="flex-1 bg-[#fcb900]" /><span className="flex-1 bg-[#dc0019]" /><span className="flex-1 bg-[#4aa223]" /><span className="flex-1 bg-[#00b1e3]" />
    </div>
  );
}

export function SignInScreen({ demo, currentUserId, build }: { demo: DemoPerson[] | null; currentUserId?: string; build?: string }) {
  return (
    <main className="relative isolate flex min-h-dvh flex-1 flex-col overflow-hidden bg-gradient-to-b from-white via-white to-teal-50/70">
      {/* A soft arc in the logo's blue, low behind the form. Decorative only. */}
      <svg aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[38vh] w-full" viewBox="0 0 1440 320" preserveAspectRatio="none">
        <path d="M0 260 C 360 120, 1080 120, 1440 260 L1440 320 L0 320 Z" fill="#00b1e3" fillOpacity="0.06" />
        <path d="M0 290 C 400 170, 1040 170, 1440 290 L1440 320 L0 320 Z" fill="#0f766e" fillOpacity="0.06" />
      </svg>

      <section aria-labelledby="sign-in-title" className="flex flex-1 items-start justify-center px-4 pb-10 pt-10 sm:items-center sm:pt-14">
        <div className="w-full max-w-[26rem] space-y-7">
          <div className="flex flex-col items-center text-center">
            <BrandMark height={64} />
            <p className="mt-4 text-[13px] font-semibold uppercase tracking-[0.16em] text-brand">CSR Portal</p>
            <h1 id="sign-in-title" className="mt-2 text-[1.625rem] font-bold leading-tight tracking-tight text-slate-900 sm:text-[1.75rem]">Welcome back</h1>
            <p className="mt-1.5 text-[15px] text-slate-600">Sign in to track project progress and reporting.</p>
          </div>
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
            <BrandStripe />
            <div className="p-5 sm:p-7">
              <SignInForm />
            </div>
          </div>
          <p className="text-center text-[13px] text-slate-500">No account, or forgot your password? Ask your Nirmaan administrator.</p>
        </div>
      </section>

      {demo && (
        <section aria-label="Demo access" className="px-4 pb-8">
          <details id="demo" className="group mx-auto w-full max-w-5xl rounded-2xl border border-slate-200/80 bg-white/80 shadow-sm backdrop-blur">
            <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3 text-left hover:bg-slate-50/80 [&::-webkit-details-marker]:hidden">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200" aria-hidden="true"><IconSparkles size={18} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-slate-900">Explore demo workspace</span>
                <span className="block text-[13px] text-slate-500">Fictional data. Sign in as a sample person from any team.</span>
              </span>
              <IconChevronDown size={18} className="shrink-0 text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="accordion-body border-t border-slate-100 p-4">
              {demo.length === 0 ? (
                <p className="text-sm text-slate-600">No demo people found. Run <code>npm run db:seed</code> first.</p>
              ) : (
                <RolePicker users={demo} currentUserId={currentUserId} />
              )}
            </div>
          </details>
          {build && <p className="mx-auto mt-3 max-w-5xl text-center text-badge text-slate-400">Demo build {build} · all names, donors and figures are fictional</p>}
        </section>
      )}
    </main>
  );
}
