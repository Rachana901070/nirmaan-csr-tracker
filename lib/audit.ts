// Audit rows for setup data and donor-update status (Step 4 "History and audit trail", T12).
// Always called with the transaction client, so the change and its audit row are saved together.
import type { Prisma } from "@/generated/prisma/client";

type AuditEntry = {
  actorId: string;
  entityType: "Project" | "ProjectDonor" | "Milestone" | "DonorUpdate" | "Donor" | "Evidence";
  entityId: string;
  action: string;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
};

export function writeAudit(tx: Prisma.TransactionClient, entry: AuditEntry) {
  return tx.auditLog.create({ data: entry });
}

/** Only the fields that actually changed, as { before, after }, with dates as "YYYY-MM-DD". */
export function diff<T extends Record<string, unknown>>(before: T, after: Partial<T>) {
  const b: Record<string, Prisma.InputJsonValue> = {};
  const a: Record<string, Prisma.InputJsonValue> = {};
  const show = (v: unknown): Prisma.InputJsonValue =>
    v instanceof Date ? v.toISOString().slice(0, 10) : ((v ?? null) as Prisma.InputJsonValue);
  for (const key of Object.keys(after)) {
    if (JSON.stringify(show(before[key])) !== JSON.stringify(show(after[key]))) { // also compares lists
      b[key] = show(before[key]);
      a[key] = show(after[key]);
    }
  }
  return { before: b, after: a, changed: Object.keys(a).length > 0 };
}
