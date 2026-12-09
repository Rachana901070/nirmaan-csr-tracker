-- Partnerships refinements (R1): donor update project scope and the structured visual report snapshot.
-- Additive only. Existing reports get allLinked = true (what they covered) and content = NULL (they keep rendering
-- from their text body). No existing row is changed in any other way and nothing is dropped.

-- AlterTable
ALTER TABLE "DonorUpdate" ADD COLUMN     "allLinked" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "content" JSONB;

-- CreateTable
CREATE TABLE "DonorUpdateProject" (
    "donorUpdateId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,

    CONSTRAINT "DonorUpdateProject_pkey" PRIMARY KEY ("donorUpdateId","projectId")
);

-- CreateIndex
CREATE INDEX "DonorUpdateProject_projectId_idx" ON "DonorUpdateProject"("projectId");

-- AddForeignKey
ALTER TABLE "DonorUpdateProject" ADD CONSTRAINT "DonorUpdateProject_donorUpdateId_fkey" FOREIGN KEY ("donorUpdateId") REFERENCES "DonorUpdate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DonorUpdateProject" ADD CONSTRAINT "DonorUpdateProject_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
