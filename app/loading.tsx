// Shown while any page loads (Task 19a). Neutral skeleton, so it fits every role's page.
export default function Loading() {
  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-page lg:pl-64" aria-busy="true">
      <p className="sr-only" role="status">
        Loading…
      </p>
      <div className="mx-auto w-full max-w-4xl animate-pulse space-y-4 px-4 py-5 sm:px-6 lg:px-8 lg:py-8" aria-hidden="true">
        <div className="h-7 w-48 rounded bg-slate-200" />
        <div className="h-4 w-80 max-w-full rounded bg-slate-200" />
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="h-20 rounded-xl bg-slate-200" />
          <div className="h-20 rounded-xl bg-slate-200" />
          <div className="h-20 rounded-xl bg-slate-200" />
        </div>
        <div className="h-32 rounded-xl bg-slate-200" />
        <div className="h-32 rounded-xl bg-slate-200" />
      </div>
    </div>
  );
}
