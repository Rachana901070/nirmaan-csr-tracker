"use client";

// Project and donor filters for the status view. Changing a filter updates the URL (?project=&donor=),
// so a filtered view can be bookmarked or shared, and the page reloads its data on the server.
import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { FilterBox, filterSelectClass } from "@/components/ui/filter-box";

type Option = { id: string; name: string };

export function StatusFilters({ projects, donors }: { projects: Option[]; donors: Option[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function set(key: "project" | "donor", value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    startTransition(() => router.push(`/status${next.size ? `?${next}` : ""}`));
  }

  return (
    <div className={`rounded-2xl border border-slate-200/70 bg-white p-3 shadow-card transition-opacity sm:p-4 ${pending ? "opacity-60" : ""}`}>
      <div className="grid gap-2 sm:grid-cols-2 lg:max-w-3xl">
        <FilterBox label="Donor">
          <select className={filterSelectClass} value={params.get("donor") ?? ""} onChange={(e) => set("donor", e.target.value)}>
            <option value="">All donors</option>
            {donors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </FilterBox>
        <FilterBox label="Project">
          <select className={filterSelectClass} value={params.get("project") ?? ""} onChange={(e) => set("project", e.target.value)}>
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </FilterBox>
      </div>
    </div>
  );
}
