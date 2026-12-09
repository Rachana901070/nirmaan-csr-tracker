// Shown while the landing or sign-in page loads (Task 19a). Signed-in pages use ShellSkeleton through their own
// loading.tsx (Task 19f), so the sidebar doesn't disappear between pages.
export default function Loading() {
  return (
    <div className="flex min-h-dvh flex-1 items-center justify-center bg-page" aria-busy="true">
      <p className="sr-only" role="status">
        Loading…
      </p>
      <div aria-hidden="true" className="h-10 w-10 animate-spin rounded-full border-4 border-brand/20 border-t-brand" />
    </div>
  );
}
