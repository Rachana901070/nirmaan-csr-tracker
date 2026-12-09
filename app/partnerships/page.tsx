// Donor updates home for Partnerships (T10; layout from the Partnerships refinements). A slim status strip, then three
// full-width sections that open and close on their own: New donor update (open), All donor updates and Donors (closed,
// each searched and paged on the server, 20 rows a page, so hundreds of records never load at once).
import Link from "next/link";
import { db } from "@/lib/db";
import { canSeeDonorContact, requirePageUser } from "@/lib/access";
import { dbDateKey, formatDate, formatDateTime, localDateKey } from "@/lib/freshness";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Avatar } from "@/components/ui/avatar";
import { IconCheckCircle, IconEye, IconFileText, IconPencil, IconPlus, IconSearch, IconSend, IconUsers } from "@/components/ui/icons";
import { AccordionSection } from "@/components/ui/accordion-section";
import { Pagination } from "@/components/ui/pagination";
import type { Prisma } from "@/generated/prisma/client";
import { NewDonorUpdateForm } from "@/components/donor-update/new-donor-update-form";
import { DoneNotice } from "@/components/removal/notice";
import type { DonorUpdateStatus } from "@/generated/prisma/enums";

export const metadata = { title: "Donor updates" };

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<DonorUpdateStatus, string> = { DRAFT: "Draft", REVIEWED: "Reviewed", APPROVED: "Approved", SENT: "Sent" };
const STATUS_CHIP: Record<DonorUpdateStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-600 ring-slate-200",
  REVIEWED: "bg-amber-50 text-amber-700 ring-amber-100",
  APPROVED: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  SENT: "bg-sky-50 text-sky-700 ring-sky-100",
};
const STATUSES = ["DRAFT", "REVIEWED", "APPROVED", "SENT"] as const;
const PAGE = 20;
const STATUS_ICON: Record<DonorUpdateStatus, React.ReactNode> = {
  DRAFT: <IconPencil size={14} />,
  REVIEWED: <IconEye size={14} />,
  APPROVED: <IconCheckCircle size={14} />,
  SENT: <IconSend size={14} />,
};

const STATUS_STYLE: Record<DonorUpdateStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-800",
  REVIEWED: "bg-amber-50 text-amber-900",
  APPROVED: "bg-emerald-50 text-emerald-800",
  SENT: "bg-sky-50 text-sky-800",
};

type Params = { uq: string; us: DonorUpdateStatus | ""; up: number; dq: string; dp: number };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const pageOf = (v: string) => Math.max(1, Math.min(10_000, Number.parseInt(v, 10) || 1));

function href(p: Params, change: Partial<Params>, anchor: string): string {
  const n = { ...p, ...change };
  const q = new URLSearchParams();
  if (n.uq) q.set("uq", n.uq);
  if (n.us) q.set("us", n.us);
  if (n.up > 1) q.set("up", String(n.up));
  if (n.dq) q.set("dq", n.dq);
  if (n.dp > 1) q.set("dp", String(n.dp));
  const s = q.toString();
  return `/partnerships${s ? `?${s}` : ""}#${anchor}`;
}

export default async function PartnershipsHome({ searchParams }: PageProps<"/partnerships">) {
  const user = await requirePageUser("PARTNERSHIPS");
  const sp = await searchParams;
  const done = one(sp.done) || undefined;
  const usRaw = one(sp.us);
  const p: Params = {
    uq: one(sp.uq).trim().slice(0, 100),
    us: (STATUSES as readonly string[]).includes(usRaw) ? (usRaw as DonorUpdateStatus) : "",
    up: pageOf(one(sp.up)),
    dq: one(sp.dq).trim().slice(0, 100),
    dp: pageOf(one(sp.dp)),
  };
  const browsingUpdates = Boolean(p.uq || p.us || p.up > 1 || one(sp.open) === "updates");
  const browsingDonors = Boolean(p.dq || p.dp > 1 || one(sp.open) === "donors");

  const updateWhere: Prisma.DonorUpdateWhereInput = {
    ...(p.us ? { status: p.us } : {}),
    ...(p.uq ? { OR: [{ title: { contains: p.uq, mode: "insensitive" } }, { donor: { name: { contains: p.uq, mode: "insensitive" } } }] } : {}),
  };
  const donorWhere: Prisma.DonorWhereInput = p.dq ? { name: { contains: p.dq, mode: "insensitive" } } : {};

  const [statusGroups, allUpdates, updateTotal, updates, donorTotal, donorPage, donorOptionsRaw] = await Promise.all([
    db.donorUpdate.groupBy({ by: ["status"], _count: { _all: true } }),
    db.donorUpdate.count(),
    db.donorUpdate.count({ where: updateWhere }),
    db.donorUpdate.findMany({
      where: updateWhere,
      orderBy: { createdAt: "desc" },
      skip: (p.up - 1) * PAGE,
      take: PAGE,
      select: {
        id: true, title: true, status: true, periodStart: true, periodEnd: true, generatedAt: true, aiDrafted: true, allLinked: true,
        donor: { select: { name: true } },
        createdBy: { select: { name: true } },
        _count: { select: { projects: true } },
      },
    }),
    db.donor.count({ where: donorWhere }),
    db.donor.findMany({
      where: donorWhere,
      orderBy: { name: "asc" },
      skip: (p.dp - 1) * PAGE,
      take: PAGE,
      select: {
        id: true, name: true, contactPerson: true, contactEmail: true,
        _count: { select: { projects: { where: { project: { state: "ACTIVE" } } }, donorUpdates: true } },
        donorUpdates: { where: { status: "SENT" }, orderBy: { periodEnd: "desc" }, take: 1, select: { periodEnd: true } },
      },
    }),
    // The donor picker needs every donor (names only, plus the suggested period start).
    db.donor.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true, name: true,
        _count: { select: { projects: { where: { project: { state: "ACTIVE" } } } } },
        donorUpdates: { where: { status: "SENT" }, orderBy: { periodEnd: "desc" }, take: 1, select: { periodEnd: true } },
      },
    }),
  ]);

  const counts = Object.fromEntries(STATUSES.map((st) => [st, statusGroups.find((g) => g.status === st)?._count._all ?? 0])) as Record<DonorUpdateStatus, number>;
  const now = new Date();
  const threeMonthsAgo = new Date(now.getTime() - 91 * 24 * 60 * 60 * 1000);
  const donorOptions = donorOptionsRaw.map((d) => {
    const lastEnd = d.donorUpdates[0]?.periodEnd;
    const suggestedStart = lastEnd ? dbDateKey(new Date(lastEnd.getTime() + 24 * 60 * 60 * 1000)) : localDateKey(threeMonthsAgo);
    return { id: d.id, name: d.name, projectCount: d._count.projects, suggestedStart };
  });
  const showContact = canSeeDonorContact(user);
  const updatePages = Math.max(1, Math.ceil(updateTotal / PAGE));
  const donorPages = Math.max(1, Math.ceil(donorTotal / PAGE));
  const searchInput = "h-9 w-full rounded-lg border border-slate-300 bg-white pr-2 pl-8 text-sm outline-none focus:border-brand";

  return (
    <AppShell user={user} width="wide">
      <div className="space-y-4">
        <PageHeader
          icon={<IconFileText size={22} />}
          title="Donor updates"
          description="Build an update from recorded progress, review it, approve it, then send it from your own email."
        />
        <DoneNotice done={done} />

        {/* Compact status overview: same colours, labels and counts as before, at a fraction of the height. */}
        <nav aria-label="Donor updates by status" className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/70 bg-white px-3 py-2 shadow-card">
          <span className="mr-1 text-xs font-medium text-slate-500">Status</span>
          {STATUSES.map((st) => (
            <Link key={st} href={href(p, { us: p.us === st ? "" : st, up: 1 }, "all-updates")} aria-current={p.us === st ? "true" : undefined}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 transition-colors ${STATUS_CHIP[st]} ${p.us === st ? "ring-2 ring-brand" : "hover:brightness-95"}`}>
              {STATUS_ICON[st]}
              {STATUS_LABEL[st]}
              <span className="tabular-nums font-semibold">{counts[st]}</span>
            </Link>
          ))}
          <span className="ml-auto text-xs text-slate-500">{allUpdates} in total</span>
        </nav>

        <AccordionSection id="new-update" title="New donor update" icon={<IconPlus size={18} />} defaultOpen={!browsingUpdates && !browsingDonors}
          description="Donor, projects, reporting period, then generate a draft.">
          <div className="pt-3">
            <NewDonorUpdateForm donors={donorOptions} today={localDateKey(now)} />
          </div>
        </AccordionSection>

        <AccordionSection id="all-updates" title="All donor updates" icon={<IconFileText size={18} />} count={allUpdates} defaultOpen={browsingUpdates} bodyClassName="p-0">
          <form action="/partnerships#all-updates" className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3" role="search">
            <label className="relative min-w-0 flex-1 basis-56">
              <span className="sr-only">Search donor updates</span>
              <IconSearch size={14} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400" />
              <input type="search" name="uq" defaultValue={p.uq} placeholder="Search by donor or title" className={searchInput} />
            </label>
            <label className="text-xs text-slate-600">
              <span className="sr-only">Status</span>
              <select name="us" defaultValue={p.us} className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm">
                <option value="">All statuses</option>
                {STATUSES.map((st) => <option key={st} value={st}>{STATUS_LABEL[st]}</option>)}
              </select>
            </label>
            {p.dq && <input type="hidden" name="dq" value={p.dq} />}
            <input type="hidden" name="open" value="updates" />
            <button type="submit" className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:border-brand">Search</button>
            {(p.uq || p.us) && <Link href={href(p, { uq: "", us: "", up: 1 }, "all-updates")} className="text-sm text-brand-strong underline underline-offset-4">Clear</Link>}
          </form>
          {updates.length === 0 ? (
            <div className="p-4">
              {allUpdates === 0 ? (
                <EmptyState title="No donor updates yet">{donorOptions.length === 0 ? "Once a donor is linked to a project, pick it and a period to build the first update." : "Pick a donor and a period above to build the first one."}</EmptyState>
              ) : (
                <EmptyState title="No donor updates match" icon={<IconSearch size={24} />}>Try another search or status.</EmptyState>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100" aria-label="Donor updates">
              {updates.map((u) => (
                <li key={u.id}>
                  <Link href={`/partnerships/donor-updates/${u.id}`}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-4 py-2.5 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_minmax(0,16rem)_5.5rem]">
                    <span className="min-w-0 truncate text-sm font-semibold text-slate-900" title={u.donor.name}>{u.donor.name}</span>
                    <span className={`justify-self-end rounded-full px-2 py-0.5 text-xs font-medium md:order-last ${STATUS_STYLE[u.status]}`}>{STATUS_LABEL[u.status]}</span>
                    <span className="col-span-2 min-w-0 text-xs text-slate-600 md:col-span-1 md:text-sm">
                      {formatDate(u.periodStart)} to {formatDate(u.periodEnd)}
                      <span className="text-slate-500"> · {u.allLinked ? "all linked projects" : `${u._count.projects} chosen project${u._count.projects === 1 ? "" : "s"}`}{u.aiDrafted ? " · AI-assisted" : ""}</span>
                    </span>
                    <span className="col-span-2 truncate text-xs text-slate-500 md:col-span-1">Built {formatDateTime(u.generatedAt)} by {u.createdBy.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {updatePages > 1 && (
            <div className="space-y-1 border-t border-slate-100 px-4 py-3">
              <Pagination page={Math.min(p.up, updatePages)} pages={updatePages} href={(n) => href(p, { up: n }, "all-updates")} />
              <p className="text-center text-xs text-slate-500">Page {Math.min(p.up, updatePages)} of {updatePages} · {updateTotal} update{updateTotal === 1 ? "" : "s"}</p>
            </div>
          )}
        </AccordionSection>

        <AccordionSection id="donors" title="Donors" icon={<IconUsers size={18} />} count={donorOptions.length} defaultOpen={browsingDonors} bodyClassName="p-0">
          <form action="/partnerships#donors" className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3" role="search">
            <label className="relative min-w-0 flex-1 basis-56">
              <span className="sr-only">Search donors</span>
              <IconSearch size={14} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400" />
              <input type="search" name="dq" defaultValue={p.dq} placeholder="Search donors" className={searchInput} />
            </label>
            {p.uq && <input type="hidden" name="uq" value={p.uq} />}
            {p.us && <input type="hidden" name="us" value={p.us} />}
            <input type="hidden" name="open" value="donors" />
            <button type="submit" className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:border-brand">Search</button>
            {p.dq && <Link href={href(p, { dq: "", dp: 1 }, "donors")} className="text-sm text-brand-strong underline underline-offset-4">Clear</Link>}
          </form>
          {donorPage.length === 0 ? (
            <div className="p-4">
              {donorOptions.length === 0 ? (
                <EmptyState title="No donors yet" icon={<IconUsers size={24} />}
                  action={<Link href="/partnerships/projects" className="text-sm font-medium text-brand-strong underline underline-offset-4">Go to Projects</Link>}>
                  Add donors on the Projects page, then link each one to the projects it funds.
                </EmptyState>
              ) : (
                <EmptyState title="No donors match" icon={<IconSearch size={24} />}>Try another name.</EmptyState>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100" aria-label="Donors">
              {donorPage.map((d) => (
                <li key={d.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 px-4 py-2.5 text-sm md:grid-cols-[auto_minmax(0,1fr)_minmax(0,16rem)_minmax(0,10rem)]">
                  <Avatar name={d.name} size="sm" />
                  <span className="min-w-0 truncate font-semibold text-slate-900">{d.name}</span>
                  <span className="col-start-2 min-w-0 truncate text-xs text-slate-500 md:col-start-auto">
                    {showContact ? `${d.contactPerson}, ${d.contactEmail}` : ""}
                  </span>
                  <span className="col-start-2 text-xs text-slate-600 md:col-start-auto md:text-right">
                    {d._count.projects} active project{d._count.projects === 1 ? "" : "s"} · {d._count.donorUpdates} update{d._count.donorUpdates === 1 ? "" : "s"}
                    {d.donorUpdates[0] ? <span className="block text-slate-500">Last sent to {formatDate(d.donorUpdates[0].periodEnd)}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {donorPages > 1 && (
            <div className="space-y-1 border-t border-slate-100 px-4 py-3">
              <Pagination page={Math.min(p.dp, donorPages)} pages={donorPages} href={(n) => href(p, { dp: n }, "donors")} />
              <p className="text-center text-xs text-slate-500">Page {Math.min(p.dp, donorPages)} of {donorPages}</p>
            </div>
          )}
        </AccordionSection>
      </div>
    </AppShell>
  );
}
