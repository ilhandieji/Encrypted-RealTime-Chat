import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service.js';

// A controller maps URLs to methods. @Controller('health') plus the global prefix
// gives /api/v1/health. @ApiTags only groups the routes in the Swagger page.
@ApiTags('health')
@Controller('health')
export class HealthController {
  // Dependency injection: we only say what we need, and Nest creates the
  // PrismaService and passes it in. We never write `new PrismaService()`.
  constructor(private readonly prisma: PrismaService) {}

  // Liveness: "is the process running?" It never touches the database.
  @Get()
  liveness() {
    return { status: 'ok' };
  }

  // Readiness: "can we serve requests?" It runs a tiny query. If the database is
  // down we throw an HTTP exception, and Nest turns it into a 503 response.
  @Get('ready')
  async readiness() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException('Database is down');
    }
    return { status: 'ok', database: 'up' };
  }
}
