// One shared Prisma client for the whole app. Only API routes and server code import this.
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function getClient(): PrismaClient {
  if (globalForPrisma.prisma) return globalForPrisma.prisma;
  const connectionString = process.env.DATABASE_URL; // pooled Neon URL at runtime
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Add it to .env.local (local) or Vercel env vars.");
  }
  const client = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  // Cache on globalThis: reused across hot reloads in dev and across requests on a warm server.
  globalForPrisma.prisma = client;
  return client;
}

// Created on first use, not on import, so "next build" works without a database URL.
export const db = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
