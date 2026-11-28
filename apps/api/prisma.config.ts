// Prisma CLI configuration (prisma generate / validate / migrate).
// Prisma v7 does not load .env by itself, so dotenv is loaded explicitly here.
// The running NestJS app does NOT use this file — it reads DATABASE_URL via ConfigModule.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env['DATABASE_URL'],
  },
});
