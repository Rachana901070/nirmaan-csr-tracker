// Real sign-in (Task 19b, E2): Better Auth with email + password on our own Postgres.
// Invite-only: there is no public sign-up. Accounts come from `npm run user:create` (and the demo seed).
// Roles live on our User row and can never be set by the person signing in.
import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/lib/db";

const HOUR = 60 * 60;

export const auth = betterAuth({
  appName: "Nirmaan CSR Portal",
  // BETTER_AUTH_SECRET (32+ random characters) and BETTER_AUTH_URL come from the environment.
  database: prismaAdapter(db, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true, // invite-only: nobody can create their own account
    minPasswordLength: 12,
    maxPasswordLength: 128,
  },
  user: {
    additionalFields: {
      // Read by our access checks. input: false means no sign-in or profile request can set it.
      role: { type: "string", required: true, input: false },
    },
  },
  session: {
    expiresIn: 12 * HOUR, // about a working day, then sign in again
    updateAge: 1 * HOUR, // an active session is extended at most once an hour
    cookieCache: { enabled: false }, // every request checks the database, so sign-out takes effect at once
  },
  rateLimit: {
    enabled: true,
    storage: "database", // shared across serverless instances on Vercel
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 }, // per address: slows guessing, still fine for a shared office connection
    },
  },
  advanced: {
    cookiePrefix: "nirmaan",
    useSecureCookies: process.env.NODE_ENV === "production",
  },
  plugins: [nextCookies()], // lets server routes set the session cookie (used by the demo one-tap login)
});
