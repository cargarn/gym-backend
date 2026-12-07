-- CreateEnum
CREATE TYPE "MembershipRole" AS ENUM ('GYM_ADMIN', 'TRAINER', 'MEMBER');

-- CreateEnum
CREATE TYPE "WeightUnit" AS ENUM ('KG', 'LB');

-- CreateEnum
CREATE TYPE "PlanAssignmentStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'ARCHIVED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "PlanChangeRequestStatus" AS ENUM ('OPEN', 'ACCEPTED', 'DECLINED');

-- CreateTable
CREATE TABLE "Gym" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "brandName" TEXT,
    "logoUrl" TEXT,
    "defaultWeightUnit" "WeightUnit" NOT NULL DEFAULT 'KG',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Gym_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Membership" (
    "id" UUID NOT NULL,
    "gymId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Membership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MembershipRoleGrant" (
    "membershipId" UUID NOT NULL,
    "role" "MembershipRole" NOT NULL,

    CONSTRAINT "MembershipRoleGrant_pkey" PRIMARY KEY ("membershipId","role")
);

-- CreateTable
CREATE TABLE "WorkoutPlan" (
    "id" UUID NOT NULL,
    "gymId" UUID NOT NULL,
    "createdByMembershipId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "WorkoutPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkoutPlanVersion" (
    "id" UUID NOT NULL,
    "workoutPlanId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkoutPlanVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkoutSession" (
    "id" UUID NOT NULL,
    "versionId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "notes" TEXT,

    CONSTRAINT "WorkoutSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkoutExercise" (
    "id" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "sets" INTEGER NOT NULL,
    "reps" TEXT NOT NULL,
    "instructions" TEXT,
    "position" INTEGER NOT NULL,

    CONSTRAINT "WorkoutExercise_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkoutPlanAssignment" (
    "id" UUID NOT NULL,
    "workoutPlanVersionId" UUID NOT NULL,
    "memberMembershipId" UUID NOT NULL,
    "trainerMembershipId" UUID NOT NULL,
    "supersedesId" UUID,
    "status" "PlanAssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "assignedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startsAt" TIMESTAMPTZ(3),

    CONSTRAINT "WorkoutPlanAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkoutCompletion" (
    "id" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "completedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkoutCompletion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkoutPlanChangeRequest" (
    "id" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "message" TEXT NOT NULL,
    "status" "PlanChangeRequestStatus" NOT NULL DEFAULT 'OPEN',
    "response" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMPTZ(3),

    CONSTRAINT "WorkoutPlanChangeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NutritionPlan" (
    "id" UUID NOT NULL,
    "gymId" UUID NOT NULL,
    "createdByMembershipId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "NutritionPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NutritionPlanVersion" (
    "id" UUID NOT NULL,
    "nutritionPlanId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NutritionPlanVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NutritionMeal" (
    "id" UUID NOT NULL,
    "versionId" UUID NOT NULL,
    "dayNumber" INTEGER,
    "name" TEXT NOT NULL,
    "timing" TEXT,
    "instructions" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "NutritionMeal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NutritionPlanAssignment" (
    "id" UUID NOT NULL,
    "nutritionPlanVersionId" UUID NOT NULL,
    "memberMembershipId" UUID NOT NULL,
    "trainerMembershipId" UUID NOT NULL,
    "supersedesId" UUID,
    "status" "PlanAssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "assignedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startsAt" TIMESTAMPTZ(3),

    CONSTRAINT "NutritionPlanAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NutritionPlanChangeRequest" (
    "id" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "message" TEXT NOT NULL,
    "status" "PlanChangeRequestStatus" NOT NULL DEFAULT 'OPEN',
    "response" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMPTZ(3),

    CONSTRAINT "NutritionPlanChangeRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Gym_slug_key" ON "Gym"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Membership_gymId_idx" ON "Membership"("gymId");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_gymId_userId_key" ON "Membership"("gymId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_gymId_id_key" ON "Membership"("gymId", "id");

-- CreateIndex
CREATE INDEX "WorkoutPlan_gymId_name_idx" ON "WorkoutPlan"("gymId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutPlan_gymId_id_key" ON "WorkoutPlan"("gymId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutPlanVersion_workoutPlanId_version_key" ON "WorkoutPlanVersion"("workoutPlanId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutPlanVersion_id_workoutPlanId_key" ON "WorkoutPlanVersion"("id", "workoutPlanId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutSession_versionId_position_key" ON "WorkoutSession"("versionId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutExercise_sessionId_position_key" ON "WorkoutExercise"("sessionId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutPlanAssignment_supersedesId_key" ON "WorkoutPlanAssignment"("supersedesId");

-- CreateIndex
CREATE INDEX "WorkoutPlanAssignment_memberMembershipId_status_idx" ON "WorkoutPlanAssignment"("memberMembershipId", "status");

-- CreateIndex
CREATE INDEX "WorkoutPlanAssignment_trainerMembershipId_status_idx" ON "WorkoutPlanAssignment"("trainerMembershipId", "status");

-- CreateIndex
CREATE INDEX "WorkoutCompletion_assignmentId_completedAt_idx" ON "WorkoutCompletion"("assignmentId", "completedAt");

-- CreateIndex
CREATE INDEX "WorkoutPlanChangeRequest_assignmentId_status_idx" ON "WorkoutPlanChangeRequest"("assignmentId", "status");

-- CreateIndex
CREATE INDEX "NutritionPlan_gymId_name_idx" ON "NutritionPlan"("gymId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "NutritionPlan_gymId_id_key" ON "NutritionPlan"("gymId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "NutritionPlanVersion_nutritionPlanId_version_key" ON "NutritionPlanVersion"("nutritionPlanId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "NutritionPlanVersion_id_nutritionPlanId_key" ON "NutritionPlanVersion"("id", "nutritionPlanId");

-- CreateIndex
CREATE UNIQUE INDEX "NutritionMeal_versionId_position_key" ON "NutritionMeal"("versionId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "NutritionPlanAssignment_supersedesId_key" ON "NutritionPlanAssignment"("supersedesId");

-- CreateIndex
CREATE INDEX "NutritionPlanAssignment_memberMembershipId_status_idx" ON "NutritionPlanAssignment"("memberMembershipId", "status");

-- CreateIndex
CREATE INDEX "NutritionPlanAssignment_trainerMembershipId_status_idx" ON "NutritionPlanAssignment"("trainerMembershipId", "status");

-- CreateIndex
CREATE INDEX "NutritionPlanChangeRequest_assignmentId_status_idx" ON "NutritionPlanChangeRequest"("assignmentId", "status");

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Membership" ADD CONSTRAINT "Membership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembershipRoleGrant" ADD CONSTRAINT "MembershipRoleGrant_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlan" ADD CONSTRAINT "WorkoutPlan_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlan" ADD CONSTRAINT "WorkoutPlan_createdByMembershipId_fkey" FOREIGN KEY ("createdByMembershipId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlanVersion" ADD CONSTRAINT "WorkoutPlanVersion_workoutPlanId_fkey" FOREIGN KEY ("workoutPlanId") REFERENCES "WorkoutPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutSession" ADD CONSTRAINT "WorkoutSession_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "WorkoutPlanVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutExercise" ADD CONSTRAINT "WorkoutExercise_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "WorkoutSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlanAssignment" ADD CONSTRAINT "WorkoutPlanAssignment_workoutPlanVersionId_fkey" FOREIGN KEY ("workoutPlanVersionId") REFERENCES "WorkoutPlanVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlanAssignment" ADD CONSTRAINT "WorkoutPlanAssignment_memberMembershipId_fkey" FOREIGN KEY ("memberMembershipId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlanAssignment" ADD CONSTRAINT "WorkoutPlanAssignment_trainerMembershipId_fkey" FOREIGN KEY ("trainerMembershipId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlanAssignment" ADD CONSTRAINT "WorkoutPlanAssignment_supersedesId_fkey" FOREIGN KEY ("supersedesId") REFERENCES "WorkoutPlanAssignment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutCompletion" ADD CONSTRAINT "WorkoutCompletion_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "WorkoutPlanAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutCompletion" ADD CONSTRAINT "WorkoutCompletion_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "WorkoutSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkoutPlanChangeRequest" ADD CONSTRAINT "WorkoutPlanChangeRequest_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "WorkoutPlanAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionPlan" ADD CONSTRAINT "NutritionPlan_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionPlan" ADD CONSTRAINT "NutritionPlan_createdByMembershipId_fkey" FOREIGN KEY ("createdByMembershipId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionPlanVersion" ADD CONSTRAINT "NutritionPlanVersion_nutritionPlanId_fkey" FOREIGN KEY ("nutritionPlanId") REFERENCES "NutritionPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionMeal" ADD CONSTRAINT "NutritionMeal_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "NutritionPlanVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionPlanAssignment" ADD CONSTRAINT "NutritionPlanAssignment_nutritionPlanVersionId_fkey" FOREIGN KEY ("nutritionPlanVersionId") REFERENCES "NutritionPlanVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionPlanAssignment" ADD CONSTRAINT "NutritionPlanAssignment_memberMembershipId_fkey" FOREIGN KEY ("memberMembershipId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionPlanAssignment" ADD CONSTRAINT "NutritionPlanAssignment_trainerMembershipId_fkey" FOREIGN KEY ("trainerMembershipId") REFERENCES "Membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionPlanAssignment" ADD CONSTRAINT "NutritionPlanAssignment_supersedesId_fkey" FOREIGN KEY ("supersedesId") REFERENCES "NutritionPlanAssignment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NutritionPlanChangeRequest" ADD CONSTRAINT "NutritionPlanChangeRequest_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "NutritionPlanAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
