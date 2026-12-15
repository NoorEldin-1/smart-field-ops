-- CreateEnum
CREATE TYPE "AssetType" AS ENUM ('CHILLER', 'AHU', 'CRAC', 'PUMP', 'POWER_METER', 'WATER_METER', 'LEAK_ROPE');

-- CreateEnum
CREATE TYPE "ReadingQuality" AS ENUM ('GOOD', 'BAD');

-- CreateEnum
CREATE TYPE "AlertKind" AS ENUM ('MACHINE', 'WASTE', 'SENSOR');

-- CreateEnum
CREATE TYPE "AlertState" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'TICKETED', 'RESOLVED', 'DISMISSED', 'CLEARED');

-- CreateEnum
CREATE TYPE "FeedbackOutcome" AS ENUM ('CONFIRMED', 'DIFFERENT_CAUSE', 'FALSE_ALARM');

-- CreateTable
CREATE TABLE "Asset" (
    "id" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "type" "AssetType" NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "criticality" TEXT NOT NULL DEFAULT 'NORMAL',
    "servesServerRoom" BOOLEAN NOT NULL DEFAULT false,
    "rating" JSONB NOT NULL,
    "siteId" TEXT NOT NULL,
    "healthScore" INTEGER,
    "healthState" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "healthDrivers" JSONB,
    "healthAt" TIMESTAMP(3),

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sensor" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "signal" TEXT NOT NULL,
    "warnHigh" DOUBLE PRECISION,
    "critHigh" DOUBLE PRECISION,
    "warnLow" DOUBLE PRECISION,
    "critLow" DOUBLE PRECISION,
    "lastValue" DOUBLE PRECISION,
    "lastAt" TIMESTAMP(3),

    CONSTRAINT "Sensor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reading" (
    "id" BIGSERIAL NOT NULL,
    "sensorId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "quality" "ReadingQuality" NOT NULL DEFAULT 'GOOD',

    CONSTRAINT "Reading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReadingAgg5m" (
    "sensorId" TEXT NOT NULL,
    "bucket" TIMESTAMP(3) NOT NULL,
    "avg" DOUBLE PRECISION NOT NULL,
    "min" DOUBLE PRECISION NOT NULL,
    "max" DOUBLE PRECISION NOT NULL,
    "n" INTEGER NOT NULL,

    CONSTRAINT "ReadingAgg5m_pkey" PRIMARY KEY ("sensorId","bucket")
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" "AlertKind" NOT NULL,
    "state" "AlertState" NOT NULL DEFAULT 'OPEN',
    "severity" "Priority" NOT NULL,
    "findingKey" TEXT NOT NULL,
    "pattern" TEXT,
    "signal" TEXT,
    "layer" INTEGER NOT NULL,
    "evidenceScore" DOUBLE PRECISION NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleAr" TEXT NOT NULL,
    "facts" JSONB NOT NULL,
    "evidence" JSONB,
    "diagnosis" JSONB,
    "workOrder" JSONB,
    "timesSeen" INTEGER NOT NULL DEFAULT 1,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "silencedUntil" TIMESTAMP(3),
    "assetId" TEXT NOT NULL,
    "ticketId" TEXT,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlertEvent" (
    "id" TEXT NOT NULL,
    "alertId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "data" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AlertEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Feedback" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "outcome" "FeedbackOutcome" NOT NULL,
    "note" TEXT,
    "by" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DemoFault" (
    "id" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "fault" TEXT NOT NULL,
    "rampMinutes" INTEGER NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedBy" TEXT NOT NULL,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "DemoFault_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Asset_tag_key" ON "Asset"("tag");

-- CreateIndex
CREATE UNIQUE INDEX "Sensor_assetId_signal_key" ON "Sensor"("assetId", "signal");

-- CreateIndex
CREATE INDEX "Reading_sensorId_at_idx" ON "Reading"("sensorId", "at");

-- CreateIndex
CREATE INDEX "Reading_at_idx" ON "Reading"("at");

-- CreateIndex
CREATE INDEX "ReadingAgg5m_bucket_idx" ON "ReadingAgg5m"("bucket");

-- CreateIndex
CREATE UNIQUE INDEX "Alert_code_key" ON "Alert"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Alert_ticketId_key" ON "Alert"("ticketId");

-- CreateIndex
CREATE INDEX "Alert_assetId_kind_state_idx" ON "Alert"("assetId", "kind", "state");

-- CreateIndex
CREATE INDEX "Alert_state_idx" ON "Alert"("state");

-- CreateIndex
CREATE UNIQUE INDEX "Feedback_ticketId_key" ON "Feedback"("ticketId");

-- AddForeignKey
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sensor" ADD CONSTRAINT "Sensor_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Reading" ADD CONSTRAINT "Reading_sensorId_fkey" FOREIGN KEY ("sensorId") REFERENCES "Sensor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReadingAgg5m" ADD CONSTRAINT "ReadingAgg5m_sensorId_fkey" FOREIGN KEY ("sensorId") REFERENCES "Sensor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlertEvent" ADD CONSTRAINT "AlertEvent_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "Alert"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "Ticket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemoFault" ADD CONSTRAINT "DemoFault_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

