-- AlterTable
ALTER TABLE "User" ADD COLUMN     "visitKey" TEXT,
ADD COLUMN     "visitUntil" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "User_visitKey_idx" ON "User"("visitKey");

-- CreateIndex
CREATE INDEX "User_visitUntil_idx" ON "User"("visitUntil");
