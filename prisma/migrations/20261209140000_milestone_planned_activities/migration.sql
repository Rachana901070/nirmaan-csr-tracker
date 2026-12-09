-- Milestone ownership change (decisions ms-1 to ms-8): planned activities on each milestone, and an alert type
-- for the Ops Manager when Partnerships change a milestone. Adds only; existing rows get an empty list.
-- AlterEnum
ALTER TYPE "AlertType" ADD VALUE 'MILESTONE_CHANGED';

-- AlterTable
ALTER TABLE "Milestone" ADD COLUMN     "plannedActivities" TEXT[] DEFAULT ARRAY[]::TEXT[];
