/*
  Warnings:

  - A unique constraint covering the columns `[userId,dedupeKey]` on the table `Alert` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `dedupeKey` to the `Alert` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Alert" ADD COLUMN     "dedupeKey" TEXT NOT NULL,
ADD COLUMN     "href" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Alert_userId_dedupeKey_key" ON "Alert"("userId", "dedupeKey");
