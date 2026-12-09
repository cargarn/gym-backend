import 'dotenv/config';
import { isEmail } from 'class-validator';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { PlatformRole } from '../src/generated/prisma/enums.js';
import { hashPassword } from '../src/auth/password-hasher.js';

const databaseUrl = process.env.DATABASE_URL;
const email = process.env.SUPERADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
const password = process.env.SUPERADMIN_BOOTSTRAP_PASSWORD;

if (!databaseUrl) {
  throw new Error('DATABASE_URL must be set before bootstrapping SuperAdmin.');
}

if (!email || !isEmail(email)) {
  throw new Error(
    'Set SUPERADMIN_BOOTSTRAP_EMAIL to the SuperAdmin account email.',
  );
}

if (!password || password.length < 12 || password.length > 128) {
  throw new Error(
    'Set SUPERADMIN_BOOTSTRAP_PASSWORD to a password between 12 and 128 characters.',
  );
}

const passwordHash = await hashPassword(password);
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

try {
  await prisma.$transaction(async (transaction) => {
    const user = await transaction.user.upsert({
      where: { email },
      update: { passwordHash },
      create: {
        email,
        displayName: 'Platform administrator',
        passwordHash,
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

  console.info(`SuperAdmin password account is configured for ${email}.`);
} finally {
  await prisma.$disconnect();
}
