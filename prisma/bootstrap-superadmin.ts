import 'dotenv/config';
import { isEmail } from 'class-validator';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PlatformRole } from '../src/generated/prisma/enums.js';

const databaseUrl = process.env.DATABASE_URL;
const email = process.env.SUPERADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();

if (!databaseUrl) {
  throw new Error('DATABASE_URL must be set before bootstrapping SuperAdmin.');
}

if (!email || !isEmail(email)) {
  throw new Error(
    'Set SUPERADMIN_BOOTSTRAP_EMAIL to the verified Google account email for the SuperAdmin.',
  );
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

try {
  await prisma.$transaction(async (transaction) => {
    const user = await transaction.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        displayName: 'Platform administrator',
      },
      select: { id: true },
    });

    const existingGrant = await transaction.platformRoleGrant.findUnique({
      where: { role: PlatformRole.SUPER_ADMIN },
      select: { userId: true },
    });

    if (existingGrant && existingGrant.userId !== user.id) {
      throw new Error(
        'A different SuperAdmin is already configured; refusing to replace it.',
      );
    }

    if (!existingGrant) {
      await transaction.platformRoleGrant.create({
        data: {
          role: PlatformRole.SUPER_ADMIN,
          userId: user.id,
        },
      });
    }
  });

  console.info(`SuperAdmin is configured for ${email}.`);
} finally {
  await prisma.$disconnect();
}
