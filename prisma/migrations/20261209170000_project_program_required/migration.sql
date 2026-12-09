-- Verticals and programs (plan step C, decision D3): every project must have a program.
-- Run ONLY after scripts/backfill-hierarchy.ts --apply and `backfill-hierarchy.ts --check` reports no unmapped projects.
-- If any project is still unmapped, Postgres rejects this statement as a whole and changes nothing.
ALTER TABLE "Project" ALTER COLUMN "programId" SET NOT NULL;
