// Demo seed and reset (plan T3, edge case E21).
// Run with: npm run db:seed. It DELETES all rows and loads the demo data again,
// so it doubles as the reset before each rehearsal.
//
// Every name, company, email and note here is FICTIONAL. Emails use example.com,
// which is reserved and can never reach a real inbox. Locations are real districts,
// used only to make the demo read naturally.
//
// Dates are relative to the day you run the seed, so "due soon", "overdue" and
// "stale" (14 days, A7) always look right on demo day.

import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
config({ quiet: true });

import { hashPassword } from "better-auth/crypto";
import { db } from "../lib/db";
import { upsertMasterData } from "../lib/hierarchy/master-data";
import type { MilestoneStatus } from "../generated/prisma/client";

// ---------- date helpers ----------
const DAY = 24 * 60 * 60 * 1000;
const now = new Date();
/** A calendar date (for @db.Date columns), n days from today; negative = past. */
function dateIn(n: number): Date {
  const d = new Date(now.getTime() + n * DAY);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}
/** A timestamp n days (and optional hours) ago, for recordedAt. */
function ago(days: number, hours = 0): Date {
  return new Date(now.getTime() - days * DAY - hours * 60 * 60 * 1000);
}

// ---------- the demo data ----------
type UpdateSeed = {
  daysAgo: number;
  status: MilestoneStatus;
  note: string;
  activities?: string;
  expectedInDays?: number; // expected completion, required when DELAYED
};
type MilestoneSeed = { title: string; dueInDays: number; updates: UpdateSeed[] };

// Planned activities set by Partnerships (decisions A14 change, ms-7), on a few milestones so the demo shows them.
const PLANNED_ACTIVITIES: Record<string, string[]> = {
  "Toilet blocks built in 5 schools": [
    "Conduct school site assessments",
    "Procure construction materials",
    "Complete civil construction",
    "Install sanitation facilities",
    "Conduct final inspection",
    "Hand over blocks to school management committees",
  ],
  "Handwashing stations installed": ["Agree station locations with each school", "Install stations and water connections", "Test water flow and drainage"],
  "First bulk order delivered": ["Confirm order quantities with the buyer", "Buy fabric and trims", "Cut, stitch and check quality", "Pack and deliver"],
  "Mid-course assessment": ["Prepare the assessment paper", "Run the assessment for both batches", "Share results with trainers"],
  "Reading-level baseline and endline": ["Train volunteers to run the reading test", "Run the baseline in all 10 schools", "Run the endline and compare"],
};
type ProjectSeed = {
  key: string;
  name: string;
  programme: string;
  /** "vertical-slug/program-slug" (verticals plan, section 5). */
  program: string;
  location: string;
  startInDays: number;
  endInDays: number;
  opsKey: "ops1" | "ops2" | "ops3";
  donors: { key: "d1" | "d2" | "d3"; frequency: "MONTHLY" | "QUARTERLY"; nextDueInDays: number }[];
  milestones: MilestoneSeed[];
};

const users = {
  ops1: { name: "Ananya Rao (demo)", email: "ananya.rao@demo.example.com", role: "OPERATIONS_MANAGER" },
  ops2: { name: "Vikram Iyer (demo)", email: "vikram.iyer@demo.example.com", role: "OPERATIONS_MANAGER" },
  ops3: { name: "Farah Sheikh (demo)", email: "farah.sheikh@demo.example.com", role: "OPERATIONS_MANAGER" },
  pa1: { name: "Meera Kulkarni (demo)", email: "meera.kulkarni@demo.example.com", role: "PARTNERSHIPS" },
  pa2: { name: "Rohan Das (demo)", email: "rohan.das@demo.example.com", role: "PARTNERSHIPS" },
  viewer: { name: "Leadership viewer (demo)", email: "leadership.viewer@demo.example.com", role: "VIEWER" },
} as const;

const donors = {
  d1: { name: "Brightwater Industries CSR Trust (fictional)", contactPerson: "Kavita Menon", contactEmail: "csr@brightwater.example.com" },
  d2: { name: "Kestrel Motors Foundation (fictional)", contactPerson: "Arjun Batra", contactEmail: "foundation@kestrel.example.com" },
  d3: { name: "Lotusfield Finance CSR (fictional)", contactPerson: "Neha Pillai", contactEmail: "csr@lotusfield.example.com" },
} as const;

const projects: ProjectSeed[] = [
  {
    key: "p1",
    name: "Digital Skills Lab, Pune",
    programme: "Digital Skills",
    program: "skill-development/digital-skills",
    location: "Pune, Maharashtra",
    startInDays: -120,
    endInDays: 120,
    opsKey: "ops1",
    donors: [{ key: "d1", frequency: "QUARTERLY", nextDueInDays: 10 }],
    milestones: [
      { title: "Lab space agreement signed", dueInDays: -100, updates: [
        { daysAgo: 110, status: "ON_TRACK", note: "Draft agreement shared with the community hall committee." },
        { daysAgo: 98, status: "COMPLETED", note: "Agreement signed for 12 months.", activities: "Site visit, signing meeting" },
      ] },
      { title: "30 computers installed", dueInDays: -40, updates: [
        { daysAgo: 60, status: "ON_TRACK", note: "Vendor confirmed delivery date." },
        { daysAgo: 38, status: "COMPLETED", note: "30 systems installed and tested; 2 replaced under warranty.", activities: "Installation, network setup" },
      ] },
      { title: "First batch of 60 learners enrolled", dueInDays: -5, updates: [
        { daysAgo: 20, status: "ON_TRACK", note: "Mobilisation drives held in 3 wards; 41 registrations so far.", activities: "3 community mobilisation drives" },
        { daysAgo: 2, status: "COMPLETED", note: "62 learners enrolled; batch split into morning and evening.", activities: "Counselling sessions, enrolment" },
      ] },
      { title: "Mid-course assessment", dueInDays: 25, updates: [] }, // never updated: "No update yet"
    ],
  },
  {
    key: "p2",
    name: "School WASH Upgrade, Nashik",
    programme: "School WASH",
    program: "water-and-sanitation/school-wash",
    location: "Nashik, Maharashtra",
    startInDays: -90,
    endInDays: 90,
    opsKey: "ops2",
    donors: [
      { key: "d1", frequency: "QUARTERLY", nextDueInDays: 10 },
      { key: "d2", frequency: "MONTHLY", nextDueInDays: 4 },
    ],
    milestones: [
      { title: "Needs survey in 8 schools", dueInDays: -60, updates: [
        { daysAgo: 58, status: "COMPLETED", note: "Survey done in all 8 schools; 5 need new toilet blocks.", activities: "School visits, survey" },
      ] },
      { title: "Toilet blocks built in 5 schools", dueInDays: 7, updates: [
        { daysAgo: 30, status: "ON_TRACK", note: "Construction started in 3 schools." },
        { daysAgo: 12, status: "AT_RISK", note: "Cement supply short after local strike; 2 schools behind.", activities: "Contractor review meeting" },
        // The demo story (W1): Ops changes this to Delayed live on stage.
      ] },
      { title: "Handwashing stations installed", dueInDays: 20, updates: [
        { daysAgo: 9, status: "ON_TRACK", note: "Fittings procured for all 8 schools." },
      ] },
      { title: "Hygiene sessions for 1,200 students", dueInDays: 60, updates: [
        { daysAgo: 6, status: "NOT_STARTED", note: "Session plan agreed with head teachers; starts after construction." },
      ] },
    ],
  },
  {
    key: "p3",
    name: "Women's Tailoring Cooperative, Hubballi",
    programme: "Entrepreneurship",
    program: "women-empowerment/entrepreneurship",
    location: "Dharwad, Karnataka",
    startInDays: -150,
    endInDays: 60,
    opsKey: "ops3",
    donors: [{ key: "d2", frequency: "MONTHLY", nextDueInDays: 4 }],
    milestones: [
      { title: "40 members trained", dueInDays: -70, updates: [
        { daysAgo: 72, status: "COMPLETED", note: "38 completed training; 2 dropped out for family reasons." },
      ] },
      { title: "Cooperative registered", dueInDays: -15, updates: [
        { daysAgo: 25, status: "DELAYED", note: "Registrar asked for revised bylaws.", expectedInDays: 10 },
        // No update since: OVERDUE (due 15 days ago, not completed) and STALE (25 days).
      ] },
      { title: "First bulk order delivered", dueInDays: 30, updates: [
        { daysAgo: 18, status: "ON_TRACK", note: "Order for 500 school uniforms confirmed by a local school trust." },
      ] },
      { title: "Monthly income report", dueInDays: 45, updates: [] },
    ],
  },
  {
    key: "p4",
    name: "Primary Health Outreach, Sangli",
    programme: "Community Health",
    program: "healthcare/community-health",
    location: "Sangli, Maharashtra",
    startInDays: -60,
    endInDays: 180,
    opsKey: "ops1",
    donors: [{ key: "d3", frequency: "QUARTERLY", nextDueInDays: 21 }],
    milestones: [
      { title: "Mobile clinic van commissioned", dueInDays: -30, updates: [
        { daysAgo: 35, status: "ON_TRACK", note: "Van fitted out; registration pending." },
        { daysAgo: 28, status: "COMPLETED", note: "Van registered and on the road.", activities: "Launch event with the gram panchayat" },
      ] },
      { title: "Health camps in 12 villages", dueInDays: 40, updates: [
        { daysAgo: 15, status: "ON_TRACK", note: "Camps held in 4 of 12 villages; 610 consultations.", activities: "4 health camps" },
        { daysAgo: 1, status: "ON_TRACK", note: "Camps held in 7 of 12 villages; 1,050 consultations in total.", activities: "3 health camps" },
      ] },
      { title: "Referral tie-up with district hospital", dueInDays: 15, updates: [
        { daysAgo: 4, status: "AT_RISK", note: "Hospital superintendent transferred; meeting being rescheduled." },
      ] },
      { title: "Six-month health review", dueInDays: 120, updates: [] },
    ],
  },
  {
    key: "p5",
    name: "Library and Reading Programme, Satara",
    programme: "Foundational Literacy",
    program: "education/foundational-literacy",
    location: "Satara, Maharashtra",
    startInDays: -200,
    endInDays: 30,
    opsKey: "ops2",
    donors: [
      { key: "d3", frequency: "QUARTERLY", nextDueInDays: 21 },
      { key: "d1", frequency: "QUARTERLY", nextDueInDays: 10 },
    ],
    milestones: [
      { title: "Libraries set up in 10 schools", dueInDays: -150, updates: [
        { daysAgo: 152, status: "COMPLETED", note: "10 libraries set up with 2,000 books in total." },
      ] },
      { title: "Reading volunteers trained", dueInDays: -120, updates: [
        { daysAgo: 118, status: "COMPLETED", note: "24 volunteers trained." },
      ] },
      { title: "Reading-level baseline and endline", dueInDays: 20, updates: [
        { daysAgo: 16, status: "ON_TRACK", note: "Endline test scheduled in all 10 schools." },
      ] },
      { title: "Handover to school committees", dueInDays: 28, updates: [
        { daysAgo: 3, status: "NOT_STARTED", note: "Handover meetings to be booked after endline." },
      ] },
    ],
  },
];

// ---------- run ----------
async function reset() {
  // Children before parents, so foreign keys never block a delete.
  await db.aiRun.deleteMany();
  await db.alert.deleteMany();
  await db.auditLog.deleteMany();
  await db.donorUpdateSource.deleteMany();
  await db.donorUpdate.deleteMany();
  await db.evidence.deleteMany();
  await db.progressUpdate.updateMany({ data: { correctsId: null } });
  await db.progressUpdate.deleteMany();
  await db.milestone.deleteMany();
  await db.projectDonor.deleteMany();
  await db.project.deleteMany();
  await db.program.deleteMany();
  await db.vertical.deleteMany();
  await db.donor.deleteMany();
  await db.user.deleteMany(); // also removes their sign-in accounts and sessions (cascade)
  await db.verification.deleteMany();
  await db.rateLimit.deleteMany();
}

async function main() {
  // P4: this script deletes every row. It only runs against a demo database.
  if (process.env.DEMO_MODE !== "true") {
    console.error("Refusing to seed: DEMO_MODE is not \"true\". The seed deletes all data, so it only runs on the demo database.");
    process.exit(1);
  }
  const demoPassword = process.env.DEMO_USER_PASSWORD ?? "";
  if (demoPassword.length < 12) {
    console.error("Set DEMO_USER_PASSWORD (12+ characters) first. Demo people sign in with it; the one-tap demo login uses it too.");
    process.exit(1);
  }
  const passwordHash = await hashPassword(demoPassword);
  const host = (process.env.DATABASE_URL ?? "").split("@")[1]?.split("/")[0] ?? "unknown host";
  console.log(`Seeding ${host} ...`);
  await reset();

  const userIds: Record<string, string> = {};
  for (const [key, u] of Object.entries(users)) {
    const user = await db.user.create({ data: { ...u, emailVerified: true } });
    userIds[key] = user.id;
    // Better Auth's email + password account: the password is stored only as a hash.
    await db.account.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: passwordHash } });
  }

  // Verticals and programs (D1: seeded master data).
  const programIds = await upsertMasterData(db);

  const donorIds: Record<string, string> = {};
  for (const [key, d] of Object.entries(donors)) {
    donorIds[key] = (await db.donor.create({ data: d })).id;
  }

  let requestCounter = 0;
  const progressIds: Record<string, string> = {}; // "p1:2" -> id of latest update, for the sample donor update
  let milestoneCount = 0;
  let updateCount = 0;

  for (const p of projects) {
    const project = await db.project.create({
      data: {
        name: p.name,
        programme: p.programme,
        programId: programIds.get(p.program)!,
        location: p.location,
        startDate: dateIn(p.startInDays),
        endDate: dateIn(p.endInDays),
        operationsManagerId: userIds[p.opsKey],
        createdAt: dateIn(Math.min(p.startInDays, 0)), // set up when the project started, so 30-day trends (19d) have a past

        donors: {
          create: p.donors.map((d) => ({
            donorId: donorIds[d.key],
            reportingFrequency: d.frequency,
            nextUpdateDue: dateIn(d.nextDueInDays),
          })),
        },
      },
    });
    await db.auditLog.create({
      data: { actorId: userIds.pa1, entityType: "Project", entityId: project.id, action: "create", after: { name: p.name } },
    });

    for (const [i, m] of p.milestones.entries()) {
      const milestone = await db.milestone.create({
        data: { projectId: project.id, title: m.title, sortOrder: i + 1, plannedDueDate: dateIn(m.dueInDays), plannedActivities: PLANNED_ACTIVITIES[m.title] ?? [], createdAt: dateIn(Math.min(p.startInDays, 0)) },
      });
      milestoneCount++;
      for (const u of m.updates) {
        const created = await db.progressUpdate.create({
          data: {
            milestoneId: milestone.id,
            status: u.status,
            note: u.note,
            activitiesDone: u.activities,
            expectedCompletionDate: u.expectedInDays !== undefined ? dateIn(u.expectedInDays) : null,
            recordedById: userIds[p.opsKey],
            recordedAt: ago(u.daysAgo, 3),
            requestId: `seed-${++requestCounter}`,
          },
        });
        progressIds[`${p.key}:${i + 1}`] = created.id;
        updateCount++;
      }
    }
  }

  // One correction, to show the append-only history (S1): the earlier entry stays, the new one points to it.
  const wrong = await db.progressUpdate.findUniqueOrThrow({ where: { id: progressIds["p4:2"] } });
  await db.progressUpdate.create({
    data: {
      milestoneId: wrong.milestoneId,
      status: "ON_TRACK",
      note: "Correction: camps held in 7 of 12 villages; 1,020 consultations in total (one camp register double-counted).",
      activitiesDone: wrong.activitiesDone,
      recordedById: wrong.recordedById,
      recordedAt: ago(0, 20),
      requestId: `seed-${++requestCounter}`,
      correctsId: wrong.id,
      correctionReason: "Register for one camp was counted twice.",
    },
  });
  updateCount++;

  // One donor update already SENT last cycle, so history and the audit trail have something to show.
  const sent = await db.donorUpdate.create({
    data: {
      donorId: donorIds.d1,
      periodStart: dateIn(-120),
      periodEnd: dateIn(-30),
      status: "SENT",
      title: "Quarterly update: Brightwater Industries CSR Trust",
      body: [
        "Summary: Two of the three funded projects are on track.",
        "Digital Skills Lab, Pune: 30 computers installed and tested.",
        "School WASH Upgrade, Nashik: needs survey completed in all 8 schools.",
        "Library and Reading Programme, Satara: 10 libraries running; 24 volunteers trained.",
        "Next steps: enrol the first learner batch in Pune; start construction in Nashik.",
      ].join("\n\n"),
      createdById: userIds.pa1,
      generatedAt: ago(33),
      reviewedAt: ago(32),
      approvedById: userIds.pa1,
      approvedAt: ago(32),
      sentAt: ago(31),
      sentTo: donors.d1.contactEmail,
      sources: {
        create: ["p1:2", "p2:1", "p5:1", "p5:2"].map((k) => ({ progressUpdateId: progressIds[k] })),
      },
    },
  });
  for (const [action, daysAgo] of [["create", 33], ["approve", 32], ["mark_sent", 31]] as const) {
    await db.auditLog.create({
      data: { actorId: userIds.pa1, entityType: "DonorUpdate", entityId: sent.id, action, createdAt: ago(daysAgo) },
    });
  }

  console.log(
    `Done: ${Object.keys(users).length} users, ${Object.keys(donors).length} donors, ${projects.length} projects, ` +
      `${milestoneCount} milestones, ${updateCount} progress updates, 1 sent donor update.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
