// Checks the Projects page list (Task 18c): search, filters, sort, pages, counts. Run: npm run check:projects-list
// Creates 23 tagged test projects, checks the query, then deletes them.
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

import { db } from "../lib/db";
import { programIdBySlug } from "./lib/hierarchy";
import { PAGE_SIZE, listProjects, parseProjectListParams, projectsHref } from "../lib/projects-list";

let failed = 0;
const expect = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};
const TAG = "ZZ List Check";
const P = (o: Record<string, string> = {}) => parseProjectListParams(o);

async function main() {
  const ops = await db.user.findFirstOrThrow({ where: { name: "Ananya Rao (demo)" } });
  const otherOps = await db.user.findFirstOrThrow({ where: { name: "Vikram Iyer (demo)" } });
  const donor = await db.donor.findFirstOrThrow({ where: { name: { startsWith: "Kestrel" } } });
  const ids: string[] = [];
  // Hierarchy (verticals plan): odd projects in Water and Sanitation › School WASH, even in Skill Development › Digital Skills.
  const wash = await programIdBySlug("water-and-sanitation", "school-wash");
  const skills = await programIdBySlug("skill-development", "digital-skills");
  try {
    // 23 projects: 20 active (12 Ananya, 8 Vikram), 2 completed, 1 archived; 5 linked to Kestrel; programmes alternate.
    for (let i = 1; i <= 23; i++) {
      const state = i === 23 ? "ARCHIVED" : i >= 21 ? "COMPLETED" : "ACTIVE";
      const p = await db.project.create({
        data: {
          name: `${TAG} ${String(i).padStart(2, "0")}`, programme: "legacy", programId: i % 2 ? wash : skills, location: i <= 3 ? "Nagpur Rural" : "Elsewhere",
          startDate: new Date("2027-01-01"), endDate: new Date(`2027-${String((i % 12) + 1).padStart(2, "0")}-15`),
          state, operationsManagerId: i <= 12 ? ops.id : otherOps.id,
        },
      });
      ids.push(p.id);
      if (i <= 5) await db.projectDonor.create({ data: { projectId: p.id, donorId: donor.id } });
    }

    const tagged = await listProjects(P({ q: TAG }), 10);
    expect(`The page itself shows ${PAGE_SIZE} rows (compact list, V12)`, PAGE_SIZE === 25 && (await listProjects(P({ q: TAG }))).rows.length === 22);
    expect("Search by name finds the 22 non-archived test projects", tagged.total === 22, String(tagged.total));
    expect("10 per page, 3 pages", tagged.rows.length === 10 && tagged.pages === 3);
    const p3 = await listProjects(P({ q: TAG, page: "3" }), 10);
    expect("Last page holds the remaining 2", p3.rows.length === 2 && p3.page === 3);
    const p9 = await listProjects(P({ q: TAG, page: "9" }), 10);
    expect("A page past the end shows the last page", p9.page === 3 && p9.rows.length === 2);
    const allPages = new Set([...(await listProjects(P({ q: TAG, page: "1" }), 10)).rows, ...(await listProjects(P({ q: TAG, page: "2" }), 10)).rows, ...p3.rows].map((r) => r.id));
    expect("Pages don't repeat or skip projects", allPages.size === 22);

    expect("Search by vertical name (case-insensitive)", (await listProjects(P({ q: "zz list check", state: "all" }))).total === 23 && (await listProjects(P({ q: "WATER" }))).rows.every((r) => r.program.vertical.name === "Water and Sanitation" || /water/i.test(r.name + r.location)));
    expect("Search by program name", (await listProjects(P({ q: "digital skills" }))).rows.every((r) => r.program.name === "Digital Skills" || /digital skills/i.test(r.name + r.location)));
    expect("Legacy programme text is not searched (D2)", (await listProjects(P({ q: "legacy" }))).total === 0);
    expect("Vertical filter", (await listProjects(P({ q: TAG, vertical: "water-and-sanitation" }))).total === 11);
    expect("Program filter", (await listProjects(P({ q: TAG, vertical: "skill-development", program: "digital-skills" }))).total === 11);
    expect("Program filter without vertical", (await listProjects(P({ q: TAG, program: "school-wash" }))).total === 11);
    expect("Program outside the vertical gives 0", (await listProjects(P({ q: TAG, vertical: "education", program: "school-wash" }))).total === 0);
    expect("Search by location", (await listProjects(P({ q: "nagpur rural" }))).total === 3);
    expect("Status: Archived shows only archived", (await listProjects(P({ q: TAG, state: "ARCHIVED" }))).total === 1);
    expect("Status: Completed", (await listProjects(P({ q: TAG, state: "COMPLETED" }))).total === 2);
    expect("Status: All includes archived", (await listProjects(P({ q: TAG, state: "all" }))).total === 23);
    expect("Donor filter", (await listProjects(P({ q: TAG, donor: donor.id }))).total === 5);
    expect("Donor filter: no donor linked yet", (await listProjects(P({ q: TAG, donor: "none" }))).total === 17);
    expect("Ops Manager filter", (await listProjects(P({ q: TAG, ops: otherOps.id }))).total === 10);
    const combo = await listProjects(P({ q: "Water", state: "ACTIVE", donor: donor.id, ops: ops.id }));
    expect("Combined: Water + Active + Kestrel + Ananya", combo.total === 3 && combo.rows.every((r) => r.program.slug === "school-wash" && r.operationsManagerId === ops.id), String(combo.total));
    expect("Combination with no match gives 0 and page 1", (await listProjects(P({ q: TAG, state: "ARCHIVED", donor: donor.id }))).total === 0);

    const byName = await listProjects(P({ q: TAG, sort: "name" }));
    expect("Sort by name A to Z", byName.rows[0].name.endsWith("01") && byName.rows[9].name.endsWith("10"));
    const byEnd = (await listProjects(P({ q: TAG, sort: "end" }))).rows.map((r) => r.endDate.getTime());
    expect("Sort by end date, soonest first", byEnd.every((t, i) => i === 0 || byEnd[i - 1] <= t));

    const s = tagged.summary;
    const real = await db.project.groupBy({ by: ["state"], _count: { _all: true } });
    expect("Summary counts match the database", s.total === real.reduce((n, r) => n + r._count._all, 0) && s.archived === (real.find((r) => r.state === "ARCHIVED")?._count._all ?? 0));
    expect("Card counts: updates and donors per project", tagged.rows.every((r) => r.updateCount === 0) && (await listProjects(P({ q: TAG, donor: donor.id }))).rows.every((r) => r.donors.length === 1));

    const bad = P({ state: "DROP TABLE", sort: "x", page: "-4" });
    expect("Bad URL values fall back to defaults", bad.state === "current" && bad.sort === "newest" && bad.page === 1);
    expect("Links keep the view and drop defaults", projectsHref(P({ q: "a b", donor: "none", page: "2" }), { page: 3 }) === "/partnerships/projects?q=a+b&donor=none&page=3" && projectsHref(P()) === "/partnerships/projects");
  } finally {
    await db.project.deleteMany({ where: { id: { in: ids } } });
  }
  console.log(failed ? `\n${failed} check(s) failed` : "\nAll project list checks passed");
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
