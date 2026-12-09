-- Portal refinements (O1): Operations Manager project reports, each frozen as a saved record.
-- Additive only: one new table. No existing table, column or row is changed, and nothing is dropped.

-- CreateTable
CREATE TABLE "OpsReport" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "allAssigned" BOOLEAN NOT NULL DEFAULT false,
    "projectIds" TEXT[],
    "dataCutoff" TIMESTAMP(3) NOT NULL,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "content" JSONB NOT NULL,
    "evidence" JSONB NOT NULL,

    CONSTRAINT "OpsReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OpsReport_reference_key" ON "OpsReport"("reference");

-- CreateIndex
CREATE INDEX "OpsReport_ownerId_generatedAt_idx" ON "OpsReport"("ownerId", "generatedAt" DESC);

-- AddForeignKey
ALTER TABLE "OpsReport" ADD CONSTRAINT "OpsReport_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
