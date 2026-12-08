// Shown for unknown addresses and for records you may not see (Task 19a). Ops Managers get the same
// page for another manager's project as for a missing one, so it never reveals what exists.
import Link from "next/link";
import { StandalonePage } from "@/components/ui/standalone-page";

export const metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <StandalonePage>
      <p className="text-sm font-semibold text-brand">404</p>
      <h1 className="text-xl font-semibold">We couldn&apos;t find that page</h1>
      <p className="text-sm text-muted-foreground">
        It may have been deleted, or it belongs to a project you aren&apos;t assigned to.
      </p>
      <Link href="/" className="inline-block rounded-xl bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-strong">
        Go to start
      </Link>
    </StandalonePage>
  );
}
