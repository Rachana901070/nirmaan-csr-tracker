// Skeleton shown while a signed-in page loads (Task 19f). It keeps the sidebar and top bar in place so the frame doesn't flash.
import { SidebarWaves } from "@/components/ui/decor";
import { BrandMark } from "@/components/brand/brand-mark";

export function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh flex-1 bg-page" aria-busy="true">
      <div aria-hidden="true" className="relative hidden w-64 shrink-0 bg-gradient-to-b from-sidebar-from via-sidebar-to to-[#0b3b3a] lg:block">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <SidebarWaves />
        </div>
        <div className="sticky top-0 flex h-dvh flex-col">
          <div className="relative shrink-0 px-5 pb-5 pt-6">
            <div className="flex items-center justify-center rounded-2xl bg-white px-4 py-3.5 shadow-md">
              <BrandMark height={70} />
            </div>
            <p className="mt-3 px-1 text-[15px] font-semibold text-white">CSR Portal</p>
            <div className="mt-1.5 h-4 w-32 rounded bg-white/10" />
          </div>
          <div className="relative mx-5 h-px bg-gradient-to-r from-white/0 via-white/25 to-white/0" />
          <div className="relative space-y-3 px-5 py-6">
            <div className="h-5 w-36 rounded bg-white/10" />
            <div className="h-5 w-28 rounded bg-white/10" />
            <div className="h-5 w-32 rounded bg-white/10" />
            <div className="h-5 w-24 rounded bg-white/10" />
          </div>
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <div aria-hidden="true" className="sticky top-0 z-30 h-16 border-b border-slate-200/70 bg-white/90 lg:hidden" />
        <p className="sr-only" role="status">
          Loading…
        </p>
        <div className="mx-auto w-full max-w-5xl animate-pulse space-y-4 px-4 py-5 sm:px-6 lg:px-8 lg:py-8" aria-hidden="true">
          <div className="h-28 rounded-2xl bg-slate-200/80" />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="h-24 rounded-2xl bg-slate-200/80" />
            <div className="h-24 rounded-2xl bg-slate-200/80" />
            <div className="h-24 rounded-2xl bg-slate-200/80" />
            <div className="h-24 rounded-2xl bg-slate-200/80" />
          </div>
          <div className="h-36 rounded-2xl bg-slate-200/80" />
          <div className="h-36 rounded-2xl bg-slate-200/80" />
        </div>
      </div>
    </div>
  );
}
