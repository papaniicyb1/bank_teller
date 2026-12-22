CREATE TABLE "AuthAttempt" (
    "id" TEXT NOT NULL,
    "identityHash" TEXT NOT NULL,
    "ipHash" TEXT,
    "outcome" TEXT NOT NULL,
    "lockWindowKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuthAttempt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AuthAttempt_lockWindowKey_key" ON "AuthAttempt"("lockWindowKey");

CREATE INDEX "AuthAttempt_createdAt_idx" ON "AuthAttempt"("createdAt");
