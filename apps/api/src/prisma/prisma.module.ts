import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

// `providers` = classes this module creates. `exports` = what other modules may use.
// @Global means any module can inject PrismaService without importing PrismaModule.
@Global()
@Module({ providers: [PrismaService], exports: [PrismaService] })
export class PrismaModule {}
