-- CreateTable
CREATE TABLE "PartnerSync" (
    "applicationId" TEXT NOT NULL,
    "tier" TEXT NOT NULL DEFAULT 'partner',
    "status" TEXT NOT NULL DEFAULT 'open',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3),
    "lastError" TEXT,
    "guildId" TEXT,
    "name" TEXT,
    "syncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PartnerSync_pkey" PRIMARY KEY ("applicationId")
);

-- CreateIndex
CREATE INDEX "PartnerSync_status_nextAttemptAt_idx" ON "PartnerSync"("status", "nextAttemptAt");

-- AddForeignKey
ALTER TABLE "PartnerSync" ADD CONSTRAINT "PartnerSync_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;
