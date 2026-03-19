CREATE TYPE "OperationalRiskLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
CREATE TYPE "OperationalEventStatus" AS ENUM ('RECORDED', 'EVIDENCE_PENDING', 'READY', 'SETTLED', 'CANCELLED');
CREATE TYPE "EvidenceType" AS ENUM ('PHOTO', 'DOCUMENT', 'SIGNATURE', 'GPS', 'SENSOR', 'CHECKLIST', 'OTHER');
CREATE TYPE "SettlementStatus" AS ENUM ('PENDING', 'RETAINED', 'PARTIALLY_RELEASED', 'RELEASED', 'CANCELLED');
CREATE TYPE "CommissionStatus" AS ENUM ('PENDING', 'RETAINED', 'RELEASED', 'CANCELLED');

CREATE TABLE "OrganizationRole" (
  "id" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "isSystem" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OrganizationRole_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Permission" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "module" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RolePermission" (
  "id" TEXT NOT NULL,
  "organizationRoleId" TEXT NOT NULL,
  "permissionId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UserOrganizationRole" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "organizationRoleId" TEXT NOT NULL,
  "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserOrganizationRole_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "OperationalEvent" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "aggregateType" TEXT NOT NULL,
  "aggregateId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "previousState" TEXT,
  "nextState" TEXT,
  "triggeredByUserId" TEXT,
  "riskLevel" "OperationalRiskLevel" NOT NULL,
  "evidenceRequired" BOOLEAN NOT NULL DEFAULT false,
  "status" "OperationalEventStatus" NOT NULL DEFAULT 'RECORDED',
  "payload" JSONB,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OperationalEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EventEvidence" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "evidenceType" "EvidenceType" NOT NULL,
  "fileUrl" TEXT,
  "gpsLat" DECIMAL(11,7),
  "gpsLng" DECIMAL(11,7),
  "deviceId" TEXT,
  "metadata" JSONB,
  "capturedAt" TIMESTAMP(3) NOT NULL,
  "hash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EventEvidence_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FinancialSettlement" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "eventId" TEXT,
  "orderId" TEXT,
  "grossAmount" DECIMAL(14,2) NOT NULL,
  "retainedAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "releasedAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "settlementStatus" "SettlementStatus" NOT NULL DEFAULT 'PENDING',
  "releasedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FinancialSettlement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "FinancialCommission" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "settlementId" TEXT NOT NULL,
  "beneficiaryCompanyId" TEXT NOT NULL,
  "commissionType" TEXT NOT NULL,
  "percentage" DECIMAL(8,4) NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "status" "CommissionStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FinancialCommission_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrganizationRole_companyId_code_key" ON "OrganizationRole"("companyId", "code");
CREATE INDEX "OrganizationRole_companyId_createdAt_idx" ON "OrganizationRole"("companyId", "createdAt");

CREATE UNIQUE INDEX "Permission_code_key" ON "Permission"("code");

CREATE UNIQUE INDEX "RolePermission_organizationRoleId_permissionId_key" ON "RolePermission"("organizationRoleId", "permissionId");
CREATE INDEX "RolePermission_permissionId_idx" ON "RolePermission"("permissionId");

CREATE UNIQUE INDEX "UserOrganizationRole_userId_organizationRoleId_key" ON "UserOrganizationRole"("userId", "organizationRoleId");
CREATE INDEX "UserOrganizationRole_organizationRoleId_idx" ON "UserOrganizationRole"("organizationRoleId");

CREATE INDEX "OperationalEvent_organizationId_occurredAt_idx" ON "OperationalEvent"("organizationId", "occurredAt");
CREATE INDEX "OperationalEvent_aggregateType_aggregateId_occurredAt_idx" ON "OperationalEvent"("aggregateType", "aggregateId", "occurredAt");
CREATE INDEX "OperationalEvent_status_riskLevel_idx" ON "OperationalEvent"("status", "riskLevel");

CREATE INDEX "EventEvidence_eventId_capturedAt_idx" ON "EventEvidence"("eventId", "capturedAt");
CREATE INDEX "EventEvidence_organizationId_createdAt_idx" ON "EventEvidence"("organizationId", "createdAt");

CREATE INDEX "FinancialSettlement_organizationId_createdAt_idx" ON "FinancialSettlement"("organizationId", "createdAt");
CREATE INDEX "FinancialSettlement_eventId_settlementStatus_idx" ON "FinancialSettlement"("eventId", "settlementStatus");
CREATE INDEX "FinancialSettlement_orderId_settlementStatus_idx" ON "FinancialSettlement"("orderId", "settlementStatus");

CREATE INDEX "FinancialCommission_organizationId_createdAt_idx" ON "FinancialCommission"("organizationId", "createdAt");
CREATE INDEX "FinancialCommission_settlementId_status_idx" ON "FinancialCommission"("settlementId", "status");
CREATE INDEX "FinancialCommission_beneficiaryCompanyId_status_idx" ON "FinancialCommission"("beneficiaryCompanyId", "status");

ALTER TABLE "OrganizationRole"
  ADD CONSTRAINT "OrganizationRole_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RolePermission"
  ADD CONSTRAINT "RolePermission_organizationRoleId_fkey"
  FOREIGN KEY ("organizationRoleId") REFERENCES "OrganizationRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RolePermission"
  ADD CONSTRAINT "RolePermission_permissionId_fkey"
  FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserOrganizationRole"
  ADD CONSTRAINT "UserOrganizationRole_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserOrganizationRole"
  ADD CONSTRAINT "UserOrganizationRole_organizationRoleId_fkey"
  FOREIGN KEY ("organizationRoleId") REFERENCES "OrganizationRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OperationalEvent"
  ADD CONSTRAINT "OperationalEvent_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "OperationalEvent"
  ADD CONSTRAINT "OperationalEvent_triggeredByUserId_fkey"
  FOREIGN KEY ("triggeredByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "EventEvidence"
  ADD CONSTRAINT "EventEvidence_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EventEvidence"
  ADD CONSTRAINT "EventEvidence_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "OperationalEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "FinancialSettlement"
  ADD CONSTRAINT "FinancialSettlement_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FinancialSettlement"
  ADD CONSTRAINT "FinancialSettlement_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "OperationalEvent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FinancialSettlement"
  ADD CONSTRAINT "FinancialSettlement_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "FinancialCommission"
  ADD CONSTRAINT "FinancialCommission_settlementId_fkey"
  FOREIGN KEY ("settlementId") REFERENCES "FinancialSettlement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "FinancialCommission"
  ADD CONSTRAINT "FinancialCommission_beneficiaryCompanyId_fkey"
  FOREIGN KEY ("beneficiaryCompanyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
