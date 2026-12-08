-- CreateEnum
CREATE TYPE "AiOutcome" AS ENUM ('KEPT', 'EDITED', 'DISCARDED');

-- AlterTable
ALTER TABLE "AiRun" ADD COLUMN     "input" JSONB,
ADD COLUMN     "outcome" "AiOutcome",
ADD COLUMN     "outcomeAt" TIMESTAMP(3);
