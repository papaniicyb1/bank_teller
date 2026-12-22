-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "LedgerAccountType" ADD VALUE 'LOAN_RECEIVABLE';
ALTER TYPE "LedgerAccountType" ADD VALUE 'LOAN_INTEREST_INCOME';

-- AlterTable
ALTER TABLE "Loan" ADD COLUMN     "disbursementTransactionId" TEXT;

-- AlterTable
ALTER TABLE "LoanRepayment" ADD COLUMN     "interestAmount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "principalAmount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "transactionId" TEXT;

-- CreateIndex
CREATE INDEX "LoanRepayment_loanId_dueDate_idx" ON "LoanRepayment"("loanId", "dueDate");

-- CreateIndex
CREATE INDEX "LoanRepayment_transactionId_idx" ON "LoanRepayment"("transactionId");

-- AddForeignKey
ALTER TABLE "Loan" ADD CONSTRAINT "Loan_disbursementTransactionId_fkey" FOREIGN KEY ("disbursementTransactionId") REFERENCES "Transaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanRepayment" ADD CONSTRAINT "LoanRepayment_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;
