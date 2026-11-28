import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';

// A small feature module that only registers its controller.
// PrismaService comes from the global PrismaModule, so we do not import it here.
@Module({ controllers: [HealthController] })
export class HealthModule {}
