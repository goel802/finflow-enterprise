CREATE TABLE "organization_settings" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "legalName" VARCHAR(200),
    "businessEmail" VARCHAR(320),
    "businessPhone" VARCHAR(40),
    "website" VARCHAR(255),
    "taxRegistrationNumber" VARCHAR(64),
    "addressLine1" VARCHAR(255),
    "city" VARCHAR(100),
    "state" VARCHAR(100),
    "postalCode" VARCHAR(32),
    "country" VARCHAR(2),
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'UTC',
    "locale" VARCHAR(20) NOT NULL DEFAULT 'en-IN',
    "dateFormat" VARCHAR(32) NOT NULL DEFAULT 'YYYY-MM-DD',
    "timeFormat" VARCHAR(8) NOT NULL DEFAULT '24h',
    "defaultCurrency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "fiscalYearStartMonth" INTEGER NOT NULL DEFAULT 4,
    "notificationPreferences" JSONB,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_settings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "organization_settings_organizationId_key" ON "organization_settings"("organizationId");

ALTER TABLE "organization_settings" ADD CONSTRAINT "organization_settings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;