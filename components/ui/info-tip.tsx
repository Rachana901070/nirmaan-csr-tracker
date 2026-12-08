// "i" button that shows a short explanation (Task 19a). Uses the browser's built-in popover
// (no JavaScript, closes on Escape or an outside click), so long explanations can leave the page body.
// Needs a unique id per page.
import { IconInfo } from "@/components/ui/icons";

export function InfoTip({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  const tipId = `tip-${id}`;
  return (
    <>
      <button
        type="button"
        popoverTarget={tipId}
        aria-label={label}
        className="inline-flex size-6 items-center justify-center rounded-full align-middle text-muted-foreground hover:bg-slate-100 hover:text-foreground"
      >
        <IconInfo size={15} />
      </button>
      <div
        id={tipId}
        popover="auto"
        role="note"
        className="m-auto max-w-xs rounded-xl border bg-white p-4 text-sm leading-relaxed text-slate-800 shadow-lg backdrop:bg-slate-900/10"
      >
        <p className="mb-1 font-medium">{label}</p>
        {children}
      </div>
    </>
  );
}
