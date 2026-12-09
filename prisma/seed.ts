import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import {
  MembershipRole,
  PlanAssignmentStatus,
  PlanChangeRequestStatus,
  WeightUnit,
} from '../src/generated/prisma/enums.js';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('DATABASE_URL must be set before seeding.');
}

const databaseHost = new URL(databaseUrl).hostname;
const localHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

if (
  process.env.NODE_ENV === 'production' ||
  process.env.SEED_LOCAL_DATA !== 'true' ||
  !localHosts.has(databaseHost)
) {
  throw new Error(
    'Refusing to seed: set SEED_LOCAL_DATA=true and use a local PostgreSQL database.',
  );
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

const seedIds = {
  workoutPlan: '10000000-0000-4000-8000-000000000001',
  workoutVersion: '10000000-0000-4000-8000-000000000002',
  workoutSession: '10000000-0000-4000-8000-000000000003',
  workoutExercise: '10000000-0000-4000-8000-000000000004',
  workoutAssignment: '10000000-0000-4000-8000-000000000005',
  workoutCompletion: '10000000-0000-4000-8000-000000000006',
  workoutChangeRequest: '10000000-0000-4000-8000-000000000007',
  nutritionPlan: '20000000-0000-4000-8000-000000000001',
  nutritionVersion: '20000000-0000-4000-8000-000000000002',
  nutritionMeal: '20000000-0000-4000-8000-000000000003',
  nutritionAssignment: '20000000-0000-4000-8000-000000000004',
} as const;

async function seedLocalData() {
  const gym = await prisma.gym.upsert({
    where: { slug: 'local-demo-gym' },
    update: {
      name: 'Local Demo Gym',
      brandName: 'Demo Gym',
      defaultWeightUnit: WeightUnit.KG,
    },
    create: {
      name: 'Local Demo Gym',
      slug: 'local-demo-gym',
      brandName: 'Demo Gym',
      defaultWeightUnit: WeightUnit.KG,
    },
  });

  const [adminUser, trainerUser, memberUser] = await Promise.all([
    prisma.user.upsert({
      where: { email: 'admin@example.test' },
      update: { displayName: 'Demo Admin' },
      create: {
        email: 'admin@example.test',
        displayName: 'Demo Admin',
      },
    }),
    prisma.user.upsert({
      where: { email: 'trainer@example.test' },
      update: { displayName: 'Demo Trainer' },
      create: {
        email: 'trainer@example.test',
        displayName: 'Demo Trainer',
      },
    }),
    prisma.user.upsert({
      where: { email: 'member@example.test' },
      update: { displayName: 'Demo Member' },
      create: {
        email: 'member@example.test',
        displayName: 'Demo Member',
      },
    }),
  ]);

  const [adminMembership, trainerMembership, memberMembership] =
    await Promise.all([
      prisma.membership.upsert({
        where: {
          gymId_userId: { gymId: gym.id, userId: adminUser.id },
        },
        update: {},
        create: { gymId: gym.id, userId: adminUser.id },
      }),
      prisma.membership.upsert({
        where: {
          gymId_userId: { gymId: gym.id, userId: trainerUser.id },
        },
        update: {},
        create: { gymId: gym.id, userId: trainerUser.id },
      }),
      prisma.membership.upsert({
        where: {
          gymId_userId: { gymId: gym.id, userId: memberUser.id },
        },
        update: {},
        create: { gymId: gym.id, userId: memberUser.id },
      }),
    ]);

  await Promise.all([
    prisma.membershipRoleGrant.upsert({
      where: {
        membershipId_role: {
          membershipId: adminMembership.id,
          role: MembershipRole.GYM_ADMIN,
        },
      },
      update: {},
      create: {
        membershipId: adminMembership.id,
        role: MembershipRole.GYM_ADMIN,
      },
    }),
    prisma.membershipRoleGrant.upsert({
      where: {
        membershipId_role: {
          membershipId: trainerMembership.id,
          role: MembershipRole.TRAINER,
        },
      },
      update: {},
      create: {
        membershipId: trainerMembership.id,
        role: MembershipRole.TRAINER,
      },
    }),
    prisma.membershipRoleGrant.upsert({
      where: {
        membershipId_role: {
          membershipId: memberMembership.id,
          role: MembershipRole.MEMBER,
        },
      },
      update: {},
      create: {
        membershipId: memberMembership.id,
        role: MembershipRole.MEMBER,
      },
    }),
  ]);

  const workoutPlan = await prisma.workoutPlan.upsert({
    where: { id: seedIds.workoutPlan },
    update: {
      gymId: gym.id,
      createdByUserId: trainerUser.id,
      createdByMembershipId: trainerMembership.id,
      name: 'Sample Full-Body Plan',
      description: 'Synthetic plan for local development and UI testing.',
    },
    create: {
      id: seedIds.workoutPlan,
      gymId: gym.id,
      createdByUserId: trainerUser.id,
      createdByMembershipId: trainerMembership.id,
      name: 'Sample Full-Body Plan',
      description: 'Synthetic plan for local development and UI testing.',
    },
  });

  const workoutVersion = await prisma.workoutPlanVersion.upsert({
    where: {
      workoutPlanId_version: { workoutPlanId: workoutPlan.id, version: 1 },
    },
    update: {},
    create: {
      id: seedIds.workoutVersion,
      workoutPlanId: workoutPlan.id,
      version: 1,
    },
  });

  await prisma.workoutSession.upsert({
    where: { id: seedIds.workoutSession },
    update: {
      versionId: workoutVersion.id,
      name: 'Full Body A',
      position: 1,
      notes: 'Example session instructions.',
    },
    create: {
      id: seedIds.workoutSession,
      versionId: workoutVersion.id,
      name: 'Full Body A',
      position: 1,
      notes: 'Example session instructions.',
    },
  });

  await prisma.workoutExercise.upsert({
    where: { id: seedIds.workoutExercise },
    update: {
      sessionId: seedIds.workoutSession,
      name: 'Bodyweight Squat',
      sets: 3,
      reps: '8',
      instructions: 'Example exercise prescription.',
      position: 1,
    },
    create: {
      id: seedIds.workoutExercise,
      sessionId: seedIds.workoutSession,
      name: 'Bodyweight Squat',
      sets: 3,
      reps: '8',
      instructions: 'Example exercise prescription.',
      position: 1,
    },
  });

  await prisma.workoutPlanAssignment.upsert({
    where: { id: seedIds.workoutAssignment },
    update: {
      workoutPlanVersionId: workoutVersion.id,
      memberMembershipId: memberMembership.id,
      trainerMembershipId: trainerMembership.id,
      status: PlanAssignmentStatus.ACTIVE,
    },
    create: {
      id: seedIds.workoutAssignment,
      workoutPlanVersionId: workoutVersion.id,
      memberMembershipId: memberMembership.id,
      trainerMembershipId: trainerMembership.id,
      status: PlanAssignmentStatus.ACTIVE,
    },
  });

  await prisma.workoutCompletion.upsert({
    where: { id: seedIds.workoutCompletion },
    update: {
      assignmentId: seedIds.workoutAssignment,
      userId: memberUser.id,
      sessionId: seedIds.workoutSession,
    },
    create: {
      id: seedIds.workoutCompletion,
      assignmentId: seedIds.workoutAssignment,
      userId: memberUser.id,
      sessionId: seedIds.workoutSession,
    },
  });

  await prisma.workoutPlanChangeRequest.upsert({
    where: { id: seedIds.workoutChangeRequest },
    update: {
      assignmentId: seedIds.workoutAssignment,
      message: 'Please review this sample plan-change request.',
      status: PlanChangeRequestStatus.OPEN,
      response: null,
      reviewedAt: null,
    },
    create: {
      id: seedIds.workoutChangeRequest,
      assignmentId: seedIds.workoutAssignment,
      message: 'Please review this sample plan-change request.',
      status: PlanChangeRequestStatus.OPEN,
    },
  });

  const nutritionPlan = await prisma.nutritionPlan.upsert({
    where: { id: seedIds.nutritionPlan },
    update: {
      gymId: gym.id,
      createdByMembershipId: trainerMembership.id,
      name: 'Sample Nutrition Plan',
      description: 'Synthetic plan for local development and UI testing.',
    },
    create: {
      id: seedIds.nutritionPlan,
      gymId: gym.id,
      createdByMembershipId: trainerMembership.id,
      name: 'Sample Nutrition Plan',
      description: 'Synthetic plan for local development and UI testing.',
    },
  });

  const nutritionVersion = await prisma.nutritionPlanVersion.upsert({
    where: {
      nutritionPlanId_version: {
        nutritionPlanId: nutritionPlan.id,
        version: 1,
      },
    },
    update: {},
    create: {
      id: seedIds.nutritionVersion,
      nutritionPlanId: nutritionPlan.id,
      version: 1,
    },
  });

  await prisma.nutritionMeal.upsert({
    where: { id: seedIds.nutritionMeal },
    update: {
      versionId: nutritionVersion.id,
      name: 'Sample Meal',
      timing: 'Example meal time',
      instructions: 'Placeholder for trainer-provided guidance.',
      position: 1,
    },
    create: {
      id: seedIds.nutritionMeal,
      versionId: nutritionVersion.id,
      name: 'Sample Meal',
      timing: 'Example meal time',
      instructions: 'Placeholder for trainer-provided guidance.',
      position: 1,
    },
  });

  await prisma.nutritionPlanAssignment.upsert({
    where: { id: seedIds.nutritionAssignment },
    update: {
      nutritionPlanVersionId: nutritionVersion.id,
      memberMembershipId: memberMembership.id,
      trainerMembershipId: trainerMembership.id,
      status: PlanAssignmentStatus.ACTIVE,
    },
    create: {
      id: seedIds.nutritionAssignment,
      nutritionPlanVersionId: nutritionVersion.id,
      memberMembershipId: memberMembership.id,
      trainerMembershipId: trainerMembership.id,
      status: PlanAssignmentStatus.ACTIVE,
    },
  });

  console.log(
    'Seeded local-demo-gym with synthetic admin, trainer, member, plans, and activity.',
  );
}

try {
  await seedLocalData();
} finally {
  await prisma.$disconnect();
}
