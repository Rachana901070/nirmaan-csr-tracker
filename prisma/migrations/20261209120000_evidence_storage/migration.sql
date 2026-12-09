-- Task 19e: evidence photos in private storage (who uploaded, consent, file details).
-- AlterTable
ALTER TABLE "Evidence" ADD COLUMN     "consentConfirmed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "contentType" TEXT NOT NULL DEFAULT 'image/jpeg',
ADD COLUMN     "height" INTEGER,
ADD COLUMN     "sizeBytes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "thumbKey" TEXT,
ADD COLUMN     "uploadedById" TEXT,
ADD COLUMN     "width" INTEGER;

-- CreateIndex
CREATE INDEX "Evidence_progressUpdateId_idx" ON "Evidence"("progressUpdateId");

-- AddForeignKey
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
