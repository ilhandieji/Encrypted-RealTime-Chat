import { Prisma } from '../generated/prisma/client.js';

// P2002 = a @unique column already has this value (e.g. a taken username).
export const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';
