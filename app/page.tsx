
import { Button } from "@/components/ui/button";

// Task 1 placeholder home page.
// Task 4 replaces this with the role picker.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-6">
      <div className="space-y-2">
        <p className="text-sm font-medium text-muted-foreground">
          Nirmaan CSR Tracker
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">
          Project progress, from the field to the donor
        </h1>
        <p className="text-sm text-muted-foreground">
          Setup check: if you can read this on your phone and the button below looks styled,
          Next.js, Tailwind CSS and shadcn/ui are working.
        </p>
      </div>

      <Button size="lg" className="w-full">
        Continue
      </Button>

      <p className="text-xs text-muted-foreground">
        Demo build with fictional data. Build{" "}
        {process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local"}
      </p>
    </main>
  );
}
