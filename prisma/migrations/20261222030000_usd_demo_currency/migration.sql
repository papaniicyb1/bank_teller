ALTER TABLE "Account" ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'USD';
ALTER TABLE "Transaction" ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'USD';
ALTER TABLE "LedgerEntry" ADD COLUMN "currency" TEXT NOT NULL DEFAULT 'USD';

UPDATE "LedgerAccount" SET "currency" = 'USD' WHERE "currency" = 'GHS';
ALTER TABLE "LedgerAccount" ALTER COLUMN "currency" SET DEFAULT 'USD';

UPDATE "Branch"
SET "name" = 'Austin Central (demo)',
    "location" = 'Fictional demo location, Austin, TX'
WHERE "code" = 'ACC';
