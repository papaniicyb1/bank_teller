-- CreateEnum
CREATE TYPE "AccountApplicationStatus" AS ENUM ('PENDING', 'QUERY', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "AccountApplication" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "status" "AccountApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "customerResponse" TEXT,
    "reviewNote" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "accountId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountApplication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AccountApplication_reference_key" ON "AccountApplication"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "AccountApplication_accountId_key" ON "AccountApplication"("accountId");

-- CreateIndex
CREATE INDEX "AccountApplication_status_createdAt_idx" ON "AccountApplication"("status", "createdAt");

-- CreateIndex
CREATE INDEX "AccountApplication_customerId_status_idx" ON "AccountApplication"("customerId", "status");

-- AddForeignKey
ALTER TABLE "AccountApplication" ADD CONSTRAINT "AccountApplication_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountApplication" ADD CONSTRAINT "AccountApplication_productId_fkey" FOREIGN KEY ("productId") REFERENCES "AccountProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountApplication" ADD CONSTRAINT "AccountApplication_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountApplication" ADD CONSTRAINT "AccountApplication_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccountApplication" ADD CONSTRAINT "AccountApplication_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE SET NULL ON UPDATE CASCADE;
