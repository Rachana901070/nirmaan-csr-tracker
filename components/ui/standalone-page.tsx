// Frame for pages shown outside the signed-in shell (404, errors): the brand mark, a soft
// countryside banner and one centred card, so they match the rest of the portal (19a.2).
import { ProgrammeTilesArt } from "@/components/ui/decor";
import { BrandMark } from "@/components/brand/brand-mark";

export function StandalonePage({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative isolate flex flex-1 items-start justify-center bg-page px-4 py-10 sm:py-16">
      <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-56 overflow-hidden bg-gradient-to-b from-brand-soft to-transparent">
        <ProgrammeTilesArt className="absolute bottom-0 right-0 aspect-[560/150] w-[min(560px,90%)]" />
      </div>
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200/70 bg-white p-6 shadow-card sm:p-8">
        <div className="flex items-center gap-2.5">
          <BrandMark height={40} />
          <span className="border-l border-slate-200 pl-2.5 text-[15px] font-semibold text-slate-900">CSR Portal</span>
        </div>
        {children}
      </div>
    </main>
  );
}
