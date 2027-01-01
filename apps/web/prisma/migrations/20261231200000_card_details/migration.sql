-- CreateEnum
CREATE TYPE "PayPer" AS ENUM ('hour', 'year');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isExample" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "CandidateProfile" ADD COLUMN     "about" TEXT,
ADD COLUMN     "availability" TEXT,
ADD COLUMN     "pastWork" TEXT,
ADD COLUMN     "payMin" DOUBLE PRECISION,
ADD COLUMN     "payPer" "PayPer";

-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "benefits" TEXT,
ADD COLUMN     "experience" TEXT,
ADD COLUMN     "payMax" DOUBLE PRECISION,
ADD COLUMN     "payMin" DOUBLE PRECISION,
ADD COLUMN     "payPer" "PayPer",
ADD COLUMN     "schedule" TEXT,
ADD COLUMN     "startDate" TEXT;
