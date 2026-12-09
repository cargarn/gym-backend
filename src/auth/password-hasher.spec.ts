import { hashPassword, verifyPassword } from './password-hasher.js';

describe('password hasher', () => {
  it('stores a one-way hash and verifies the original password', async () => {
    const password = 'correct horse battery staple';
    const passwordHash = await hashPassword(password);

    expect(passwordHash).not.toContain(password);
    await expect(verifyPassword(password, passwordHash)).resolves.toBe(true);
    await expect(verifyPassword('different password', passwordHash)).resolves.toBe(
      false,
    );
  });

  it('rejects malformed stored hashes', async () => {
    await expect(verifyPassword('password', 'not-a-hash')).resolves.toBe(false);
  });
});
