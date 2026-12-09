// Create a staff account, or reset its password (Task 19b, invite-only sign-in).
//   npm run user:create -- --email asha@nirmaan.org --name "Asha Patil" --role PARTNERSHIPS
//   npm run user:create -- --email asha@nirmaan.org --reset-password
// Prints a random temporary password ONCE. Send it to the person privately (not by email or chat in full),
// and remind them it's for this portal only. Roles: OPERATIONS_MANAGER, PARTNERSHIPS, VIEWER.
// Runs against whatever DATABASE_URL points at, so check the host it prints before you confirm.
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
config({ quiet: true });

import { parseArgs } from "node:util";
import { createInterface } from "node:readline/promises";
import { z } from "zod";
import { hashPassword, generateRandomString } from "better-auth/crypto";
import { db } from "../lib/db";

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    name: { type: "string" },
    role: { type: "string" },
    "reset-password": { type: "boolean", default: false },
    yes: { type: "boolean", default: false },
  },
});

const Input = z.object({
  email: z.email().transform((e) => e.toLowerCase()),
  name: z.string().trim().min(2).max(80).optional(),
  role: z.enum(["OPERATIONS_MANAGER", "PARTNERSHIPS", "VIEWER"]).optional(),
});

async function main() {
  const parsed = Input.safeParse(values);
  if (!parsed.success) {
    console.error("Usage: npm run user:create -- --email <email> --name <name> --role <OPERATIONS_MANAGER|PARTNERSHIPS|VIEWER>");
    console.error("   or: npm run user:create -- --email <email> --reset-password");
    process.exit(1);
  }
  const { email, name, role } = parsed.data;
  const reset = values["reset-password"];
  const host = (process.env.DATABASE_URL ?? "").split("@")[1]?.split("/")[0] ?? "unknown host";

  const existing = await db.user.findUnique({ where: { email }, select: { id: true, name: true, role: true } });
  if (reset && !existing) throw new Error(`No account for ${email}.`);
  if (!reset && existing) throw new Error(`${email} already has an account (${existing.role}). Use --reset-password to issue a new password.`);
  if (!reset && (!name || !role)) throw new Error("--name and --role are required for a new account.");

  const summary = reset ? `Reset the password for ${email}` : `Create ${role} account for ${name} <${email}>`;
  if (!values.yes) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(`${summary} on ${host}? Type yes: `);
    rl.close();
    if (answer.trim().toLowerCase() !== "yes") return console.log("Nothing changed.");
  }

  const password = generateRandomString(20, "a-z", "A-Z", "0-9");
  const hash = await hashPassword(password);

  await db.$transaction(async (tx) => {
    if (reset && existing) {
      const updated = await tx.account.updateMany({ where: { userId: existing.id, providerId: "credential" }, data: { password: hash } });
      if (updated.count === 0) await tx.account.create({ data: { userId: existing.id, accountId: existing.id, providerId: "credential", password: hash } });
      await tx.session.deleteMany({ where: { userId: existing.id } }); // signs them out everywhere
    } else {
      const user = await tx.user.create({ data: { email, name: name!, role: role!, emailVerified: true } });
      await tx.account.create({ data: { userId: user.id, accountId: user.id, providerId: "credential", password: hash } });
    }
  });

  console.log(`${summary}: done.`);
  console.log(`Temporary password (shown once): ${password}`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
