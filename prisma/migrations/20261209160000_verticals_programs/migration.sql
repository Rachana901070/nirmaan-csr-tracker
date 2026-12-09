-- Verticals and programs (plan step A). Additive only: two new tables and one nullable column.
-- No existing row is changed. Projects are mapped afterwards by scripts/backfill-hierarchy.ts.

CREATE TABLE "Vertical" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Vertical_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Program" (
    "id" TEXT NOT NULL,
    "verticalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Program_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Vertical_name_key" ON "Vertical"("name");
CREATE UNIQUE INDEX "Vertical_slug_key" ON "Vertical"("slug");
CREATE UNIQUE INDEX "Program_verticalId_name_key" ON "Program"("verticalId", "name");
CREATE UNIQUE INDEX "Program_verticalId_slug_key" ON "Program"("verticalId", "slug");
CREATE INDEX "Program_verticalId_sortOrder_idx" ON "Program"("verticalId", "sortOrder");

ALTER TABLE "Program" ADD CONSTRAINT "Program_verticalId_fkey" FOREIGN KEY ("verticalId") REFERENCES "Vertical"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Project" ADD COLUMN "programId" TEXT;
CREATE INDEX "Project_programId_idx" ON "Project"("programId");
ALTER TABLE "Project" ADD CONSTRAINT "Project_programId_fkey" FOREIGN KEY ("programId") REFERENCES "Program"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
