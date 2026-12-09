// Projects page view state (Task 18c): what the URL's search params mean. Safe in browser and server code.
export const PAGE_SIZE = 25; // E1: compact rows (decision V12)

export const STATE_FILTERS = ["current", "all", "ACTIVE", "ON_HOLD", "COMPLETED", "ARCHIVED"] as const;
export type StateFilter = (typeof STATE_FILTERS)[number];
export const STATE_FILTER_LABELS: Record<StateFilter, string> = {
  current: "All except archived",
  all: "All, including archived",
  ACTIVE: "Active",
  ON_HOLD: "On hold",
  COMPLETED: "Completed",
  ARCHIVED: "Archived",
};

export const SORTS = ["newest", "name", "end"] as const;
export type Sort = (typeof SORTS)[number];
export const SORT_LABELS: Record<Sort, string> = { newest: "Newest first", name: "Name A to Z", end: "End date, soonest first" };

/** vertical and program are slugs (verticals plan, section 8), so shared links stay readable. */
export type ProjectListParams = { q: string; vertical: string; program: string; state: StateFilter; donor: string; ops: string; sort: Sort; page: number };

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

/** Unknown or missing values fall back to the defaults, so a hand-edited URL never breaks the page. */
export function parseProjectListParams(sp: Raw): ProjectListParams {
  const state = one(sp.state) as StateFilter;
  const sort = one(sp.sort) as Sort;
  const page = Number.parseInt(one(sp.page), 10);
  return {
    q: one(sp.q).trim().slice(0, 100),
    vertical: one(sp.vertical).slice(0, 80),
    program: one(sp.program).slice(0, 80),
    state: STATE_FILTERS.includes(state) ? state : "current",
    donor: one(sp.donor).slice(0, 40), // a donor id, or "none" for projects with no donor yet
    ops: one(sp.ops).slice(0, 40),
    sort: SORTS.includes(sort) ? sort : "newest",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

/** True when any search or filter differs from the default view (sort and page don't count). */
export function hasActiveFilters(p: ProjectListParams) {
  return p.q !== "" || p.vertical !== "" || p.program !== "" || p.state !== "current" || p.donor !== "" || p.ops !== "";
}

/** Builds a projects-page URL that keeps the current view, with some values changed. */
export function projectsHref(p: ProjectListParams, change: Partial<ProjectListParams> & { done?: string } = {}) {
  const next = { ...p, ...change };
  const sp = new URLSearchParams();
  if (next.q) sp.set("q", next.q);
  if (next.vertical) sp.set("vertical", next.vertical);
  if (next.program) sp.set("program", next.program);
  if (next.state !== "current") sp.set("state", next.state);
  if (next.donor) sp.set("donor", next.donor);
  if (next.ops) sp.set("ops", next.ops);
  if (next.sort !== "newest") sp.set("sort", next.sort);
  if (next.page > 1) sp.set("page", String(next.page));
  if (change.done) sp.set("done", change.done);
  const s = sp.toString();
  return `/partnerships/projects${s ? `?${s}` : ""}`;
}
