"use client";

// Quick voice update, made prominent (portal refinements, section 7). Two ways in, one workflow:
//   - phones and tablets: a floating "Voice update" button in the bottom-right corner (there is no bottom menu to cover);
//   - laptops and desktops: a large "Record voice update" button beside the My milestones heading.
// Both open the existing QuickVoiceUpdate in a window (a native <dialog>: focus stays inside, Escape closes it). Opening
// the window never starts the microphone: recording starts only when the person presses Record inside it. Closing the
// window unmounts the recorder, which stops and drops any recording in progress.
import { useEffect, useRef, useState } from "react";
import { IconMic, IconX } from "@/components/ui/icons";
import { QuickVoiceUpdate } from "./quick-voice-update";
import type { PickerGroup } from "./manual-picker";

export function VoiceLauncher({ maxSeconds, groups }: { maxSeconds: number; groups: PickerGroup[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0); // a fresh workflow each time the window opens

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const openIt = () => {
    setSession((n) => n + 1);
    setOpen(true);
  };

  return (
    <>
      <button type="button" onClick={openIt} aria-haspopup="dialog"
        className="hidden h-12 items-center gap-2.5 rounded-full bg-brand pl-4 pr-5 text-body font-semibold text-white shadow-md ring-4 ring-brand/15 transition-colors hover:bg-brand-strong lg:inline-flex">
        <span className="flex size-8 items-center justify-center rounded-full bg-white/15" aria-hidden="true"><IconMic size={18} /></span>
        Record voice update
      </button>

      {/* Phones and tablets: fixed bottom-right, clear of the page's own controls (the page leaves room at the bottom). */}
      <button type="button" onClick={openIt} aria-haspopup="dialog"
        className="fixed right-4 z-40 inline-flex h-14 items-center gap-2 rounded-full bg-brand pl-4 pr-5 text-[15px] font-semibold text-white shadow-lg shadow-brand/30 ring-4 ring-white transition-colors hover:bg-brand-strong lg:hidden"
        style={{ bottom: "max(1rem, env(safe-area-inset-bottom))" }}>
        <IconMic size={22} />
        Voice update
      </button>

      <dialog ref={ref} onClose={() => setOpen(false)} aria-labelledby="voice-dialog-title"
        className="m-0 mt-auto w-full max-w-none rounded-t-3xl bg-white p-0 shadow-2xl backdrop:bg-slate-900/40 sm:m-auto sm:max-w-lg sm:rounded-3xl">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="flex size-10 items-center justify-center rounded-full bg-brand-soft text-brand-strong" aria-hidden="true"><IconMic size={20} /></span>
          <h2 id="voice-dialog-title" className="flex-1 text-section font-semibold text-slate-900">Quick voice update</h2>
          <button type="button" onClick={() => setOpen(false)} className="inline-flex size-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100" aria-label="Close">
            <IconX size={20} />
          </button>
        </div>
        <div className="max-h-[75vh] overflow-y-auto px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {open && <QuickVoiceUpdate key={session} maxSeconds={maxSeconds} groups={groups} variant="dialog" />}
        </div>
      </dialog>
    </>
  );
}
