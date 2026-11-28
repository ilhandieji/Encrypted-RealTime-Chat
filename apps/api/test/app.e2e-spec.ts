import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

// An e2e test starts the real app (with the real database from .env) and sends
// real HTTP requests to it.
describe('Health (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1'); // main.ts is not used here, so repeat it
    await app.init();
  });

  afterAll(() => app.close());

  it('GET /api/v1/health is ok', () =>
    request(app.getHttpServer()).get('/api/v1/health').expect(200));

  it('GET /api/v1/health/ready reaches the database', () =>
    request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(200)
      .expect({ status: 'ok', database: 'up' }));
});
