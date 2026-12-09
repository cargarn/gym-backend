BEGIN;

ALTER TABLE "User"
  ADD COLUMN "passwordHash" TEXT;

CREATE TABLE "AccountInvitation" (
  "id" UUID NOT NULL,
  "email" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "gymId" UUID NOT NULL,
  "role" "MembershipRole" NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "createdByUserId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "acceptedAt" TIMESTAMPTZ(3),
  CONSTRAINT "AccountInvitation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AccountInvitation_tokenHash_key"
  ON "AccountInvitation"("tokenHash");
CREATE INDEX "AccountInvitation_gymId_email_acceptedAt_idx"
  ON "AccountInvitation"("gymId", "email", "acceptedAt");
CREATE INDEX "AccountInvitation_expiresAt_idx"
  ON "AccountInvitation"("expiresAt");

ALTER TABLE "AccountInvitation"
  ADD CONSTRAINT "AccountInvitation_gymId_fkey"
  FOREIGN KEY ("gymId") REFERENCES "Gym"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AccountInvitation"
  ADD CONSTRAINT "AccountInvitation_createdByUserId_fkey"
  FOREIGN KEY ("createdByUserId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
