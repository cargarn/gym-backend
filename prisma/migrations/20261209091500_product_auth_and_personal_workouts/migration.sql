BEGIN;

-- CreateEnum
CREATE TYPE "PlatformRole" AS ENUM ('SUPER_ADMIN');

-- CreateEnum
CREATE TYPE "UserTier" AS ENUM ('NORMAL', 'PREMIUM');

-- CreateEnum
CREATE TYPE "AuthProvider" AS ENUM ('GOOGLE');

-- DropForeignKey
ALTER TABLE "WorkoutPlan" DROP CONSTRAINT "WorkoutPlan_createdByMembershipId_fkey";

-- DropForeignKey
ALTER TABLE "WorkoutCompletion" DROP CONSTRAINT "WorkoutCompletion_assignmentId_fkey";

-- Add account tier with a safe default for existing users.
ALTER TABLE "User" ADD COLUMN "tier" "UserTier" NOT NULL DEFAULT 'NORMAL';

-- Make ownership nullable only for gym context; every plan still has a user owner.
ALTER TABLE "WorkoutPlan"
  ADD COLUMN "createdByUserId" UUID,
  ALTER COLUMN "gymId" DROP NOT NULL,
  ALTER COLUMN "createdByMembershipId" DROP NOT NULL;

UPDATE "WorkoutPlan" AS plan
SET "createdByUserId" = membership."userId"
FROM "Membership" AS membership
WHERE membership."id" = plan."createdByMembershipId";

ALTER TABLE "WorkoutPlan"
  ALTER COLUMN "createdByUserId" SET NOT NULL,
  ADD CONSTRAINT "WorkoutPlan_creator_scope_check"
    CHECK (
      ("gymId" IS NULL AND "createdByMembershipId" IS NULL)
      OR ("gymId" IS NOT NULL AND "createdByMembershipId" IS NOT NULL)
    );

-- Preserve the owner on completions so user-authored routines can be tracked
-- without creating an artificial trainer assignment.
ALTER TABLE "WorkoutCompletion"
  ADD COLUMN "userId" UUID,
  ALTER COLUMN "assignmentId" DROP NOT NULL;

UPDATE "WorkoutCompletion" AS completion
SET "userId" = membership."userId"
FROM "WorkoutPlanAssignment" AS assignment
JOIN "Membership" AS membership
  ON membership."id" = assignment."memberMembershipId"
WHERE assignment."id" = completion."assignmentId";

ALTER TABLE "WorkoutCompletion"
  ALTER COLUMN "userId" SET NOT NULL;

-- CreateTable
CREATE TABLE "PlatformRoleGrant" (
  "role" "PlatformRole" NOT NULL,
  "userId" UUID NOT NULL,
  "grantedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlatformRoleGrant_pkey" PRIMARY KEY ("role")
);

-- CreateTable
CREATE TABLE "AuthIdentity" (
  "id" UUID NOT NULL,
  "provider" "AuthProvider" NOT NULL,
  "providerSubject" TEXT NOT NULL,
  "userId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastUsedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuthIdentity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuthSession" (
  "id" UUID NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "userId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "AuthSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlatformRoleGrant_userId_key" ON "PlatformRoleGrant"("userId");
CREATE INDEX "AuthIdentity_userId_idx" ON "AuthIdentity"("userId");
CREATE UNIQUE INDEX "AuthIdentity_provider_providerSubject_key"
  ON "AuthIdentity"("provider", "providerSubject");
CREATE UNIQUE INDEX "AuthSession_tokenHash_key" ON "AuthSession"("tokenHash");
CREATE INDEX "AuthSession_userId_expiresAt_idx" ON "AuthSession"("userId", "expiresAt");
CREATE UNIQUE INDEX "Membership_gymId_id_userId_key" ON "Membership"("gymId", "id", "userId");
CREATE INDEX "WorkoutPlan_createdByUserId_name_idx" ON "WorkoutPlan"("createdByUserId", "name");
CREATE INDEX "WorkoutCompletion_userId_completedAt_idx" ON "WorkoutCompletion"("userId", "completedAt");

-- AddForeignKey
ALTER TABLE "PlatformRoleGrant"
  ADD CONSTRAINT "PlatformRoleGrant_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AuthIdentity"
  ADD CONSTRAINT "AuthIdentity_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AuthSession"
  ADD CONSTRAINT "AuthSession_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "WorkoutPlan"
  ADD CONSTRAINT "WorkoutPlan_gymId_createdByMembershipId_createdByUserId_fkey"
  FOREIGN KEY ("gymId", "createdByMembershipId", "createdByUserId")
  REFERENCES "Membership"("gymId", "id", "userId")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WorkoutPlan"
  ADD CONSTRAINT "WorkoutPlan_createdByUserId_fkey"
  FOREIGN KEY ("createdByUserId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WorkoutCompletion"
  ADD CONSTRAINT "WorkoutCompletion_assignmentId_fkey"
  FOREIGN KEY ("assignmentId") REFERENCES "WorkoutPlanAssignment"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "WorkoutCompletion"
  ADD CONSTRAINT "WorkoutCompletion_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
