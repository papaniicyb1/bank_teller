-- CreateEnum
CREATE TYPE "ScheduledPaymentFrequency" AS ENUM ('ONCE', 'MONTHLY');

-- CreateEnum
CREATE TYPE "ScheduledPaymentStatus" AS ENUM ('ACTIVE', 'PAUSED', 'PROCESSING', 'COMPLETED', 'CANCELLED', 'FAILED');

-- CreateTable
CREATE TABLE "ScheduledPayment" (
    "id" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "type" "BillPaymentType" NOT NULL,
    "accountReference" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "frequency" "ScheduledPaymentFrequency" NOT NULL,
    "remainingRuns" INTEGER NOT NULL,
    "nextRunAt" TIMESTAMP(3) NOT NULL,
    "lastRunAt" TIMESTAMP(3),
    "processingStartedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "status" "ScheduledPaymentStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScheduledPayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ScheduledPayment_requestKey_key" ON "ScheduledPayment"("requestKey");

-- CreateIndex
CREATE INDEX "ScheduledPayment_status_nextRunAt_idx" ON "ScheduledPayment"("status", "nextRunAt");

-- CreateIndex
CREATE INDEX "ScheduledPayment_customerId_createdAt_idx" ON "ScheduledPayment"("customerId", "createdAt");

-- AddForeignKey
ALTER TABLE "ScheduledPayment" ADD CONSTRAINT "ScheduledPayment_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduledPayment" ADD CONSTRAINT "ScheduledPayment_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
