"use client";
// Optional photos on a progress update (Task 19e). Up to 3, each with a caption, plus one consent tick.
// Photos are shrunk on the phone first (max 2000 px JPEG), which keeps uploads small on weak signal and
// already drops most metadata; the server then re-encodes them and strips whatever is left.
import { useId, useRef, useState } from "react";
import { IconCamera, IconX } from "@/components/ui/icons";

export type PickedPhoto = { key: string; blob: Blob; preview: string; caption: string; uploaded?: boolean };
export const MAX_PHOTOS = 3;

/** Shrinks and re-encodes a photo in the browser. Throws a plain-language Error if the phone can't read it. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Choose a photo (JPEG, PNG or WebP).");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("This phone can't read that photo. Take it with the camera, or save it as JPEG first.");
  }
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("Couldn't prepare that photo. Try another one.");
  return blob;
}

/** Uploads the photos not yet uploaded to a saved update. Returns the error of the first failure, or null. */
export async function uploadPhotos(updateId: string, photos: PickedPhoto[], onDone: (key: string) => void): Promise<string | null> {
  for (const p of photos) {
    if (p.uploaded) continue;
    const form = new FormData();
    form.set("file", p.blob, "photo.jpg");
    form.set("caption", p.caption);
    form.set("consent", "yes");
    const res = await fetch(`/api/progress-updates/${updateId}/evidence`, { method: "POST", body: form }).catch(() => null);
    if (!res) return "No connection while uploading photos.";
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return data.fieldErrors?.caption?.[0] ?? data.error ?? "A photo couldn't be uploaded.";
    }
    onDone(p.key);
  }
  return null;
}

export function PhotoPicker({
  photos,
  onChange,
  consent,
  onConsent,
  error,
  disabled,
}: {
  photos: PickedPhoto[];
  onChange: (next: PickedPhoto[]) => void;
  consent: boolean;
  onConsent: (v: boolean) => void;
  error?: string | null;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const full = photos.length >= MAX_PHOTOS;
  const [localError, setLocalError] = useState<string | null>(null);

  async function add(files: FileList | null) {
    if (!files) return;
    setLocalError(null);
    const next = [...photos];
    const problems: string[] = [];
    for (const file of Array.from(files).slice(0, MAX_PHOTOS - photos.length)) {
      try {
        const blob = await shrinkPhoto(file);
        next.push({ key: crypto.randomUUID(), blob, preview: URL.createObjectURL(blob), caption: "" });
      } catch (e) {
        problems.push(e instanceof Error ? e.message : "Couldn't add that photo.");
      }
    }
    onChange(next);
    if (input.current) input.current.value = "";
    if (problems.length) setLocalError(problems[0]); // a visible message, never a browser dialog
  }

  return (
    <fieldset className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/60 p-3" disabled={disabled}>
      <legend className="px-1 text-sm font-semibold">
        Photos <span className="font-normal text-muted-foreground">(optional, up to {MAX_PHOTOS})</span>
      </legend>
      {photos.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {photos.map((p, i) => (
            <li key={p.key} className="space-y-1.5 rounded-xl bg-white p-2 ring-1 ring-slate-200">
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the shrunk photo */}
                <img src={p.preview} alt={p.caption || `Photo ${i + 1}`} className="aspect-[4/3] w-full rounded-lg object-cover" />
                {!p.uploaded && (
                  <button
                    type="button"
                    onClick={() => { URL.revokeObjectURL(p.preview); onChange(photos.filter((x) => x.key !== p.key)); }}
                    className="absolute right-1.5 top-1.5 flex size-8 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow"
                    aria-label={`Remove photo ${i + 1}`}
                  >
                    <IconX size={16} />
                  </button>
                )}
                {p.uploaded && <span className="absolute left-1.5 top-1.5 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-medium text-white">Uploaded</span>}
              </div>
              <label className="block text-xs font-medium text-slate-700">
                Caption
                <input
                  value={p.caption}
                  onChange={(e) => onChange(photos.map((x) => (x.key === p.key ? { ...x, caption: e.target.value } : x)))}
                  maxLength={200}
                  readOnly={p.uploaded}
                  placeholder="e.g. New toilet block, school 2"
                  className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm outline-none focus:border-brand"
                />
              </label>
            </li>
          ))}
        </ul>
      )}
      {!full && (
        <>
          <input
            ref={input}
            id={`${id}-file`}
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            className="sr-only"
            onChange={(e) => void add(e.target.files)}
          />
          <label
            htmlFor={`${id}-file`}
            className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-white px-3 text-sm font-medium text-brand-strong transition hover:border-brand"
          >
            <IconCamera size={18} />
            {photos.length ? "Add another photo" : "Take or choose a photo"}
          </label>
        </>
      )}
      {photos.length > 0 && (
        <label className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" checked={consent} onChange={(e) => onConsent(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[var(--brand)]" />
          <span>
            Anyone recognisable in these photos agreed to be photographed, and no caption names a person.
            <span className="block text-xs text-slate-500">Photos stay inside the portal. Location data is removed.</span>
          </span>
        </label>
      )}
      {(error ?? localError) && <p role="alert" className="text-sm text-red-700">{error ?? localError}</p>}
    </fieldset>
  );
}
