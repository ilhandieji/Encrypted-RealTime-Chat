import { randomInt } from 'node:crypto';
import type { PrismaService } from '../prisma/prisma.service.js';

// Turns an email or a name into a valid username base: "Sara.Kim+x@ex.com" -> "sara.kim".
function base(seed: string): string {
  const cleaned = seed
    .split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, 15);
  return cleaned.length >= 3 ? cleaned : `user${cleaned}`;
}

// Used at sign-up (password or OAuth): the first free one of "sara", "sara1234", ...
// The user can change it later on the profile page.
export async function generateUsername(
  prisma: PrismaService,
  seed: string,
): Promise<string> {
  const start = base(seed);
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate =
      attempt === 0 ? start : `${start}${randomInt(1000, 9999)}`;
    const taken = await prisma.user.findUnique({
      where: { username: candidate },
      select: { id: true },
    });
    if (!taken) return candidate;
  }
  return `user${randomInt(10 ** 8, 10 ** 9)}`;
}
