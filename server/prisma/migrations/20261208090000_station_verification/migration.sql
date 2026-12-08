-- Station verification.
-- New stations start as PENDING and are hidden from drivers until an admin or manager approves them.
-- Owners upload four PDF proofs (StationDocument) and fill in technical / electrical details.
-- Stations that already exist stay live: they are marked APPROVED below.

-- CreateEnum
CREATE TYPE "StationDocType" AS ENUM ('IDENTITY_KYC', 'CHARGER_DATASHEET', 'ELECTRICAL_SAFETY', 'COMMISSIONING');

-- AlterTable
ALTER TABLE "Station" ADD COLUMN     "approvalStatus" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "discomName" TEXT,
ADD COLUMN     "hasEarthing" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "hasEmergencyStop" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "hasMcb" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "hasRccb" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "hasSurgeProtection" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "ipRating" TEXT,
ADD COLUMN     "isOutdoor" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "loadSanctionNo" TEXT,
ADD COLUMN     "meterNo" TEXT,
ADD COLUMN     "rejectionReason" TEXT,
ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedById" INTEGER,
ADD COLUMN     "sanctionedLoadKw" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "StationDocument" (
    "id" SERIAL NOT NULL,
    "stationId" INTEGER NOT NULL,
    "type" "StationDocType" NOT NULL,
    "fileName" TEXT NOT NULL,
    "storedName" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "uploadedById" INTEGER NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StationDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StationDocument_stationId_type_key" ON "StationDocument"("stationId", "type");

-- CreateIndex
CREATE INDEX "Station_approvalStatus_idx" ON "Station"("approvalStatus");

-- AddForeignKey
ALTER TABLE "Station" ADD CONSTRAINT "Station_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StationDocument" ADD CONSTRAINT "StationDocument_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "Station"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StationDocument" ADD CONSTRAINT "StationDocument_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Existing stations were already live before verification existed
UPDATE "Station" SET "approvalStatus" = 'APPROVED', "reviewedAt" = CURRENT_TIMESTAMP;
