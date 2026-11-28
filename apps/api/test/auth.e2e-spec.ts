import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

// Uses the real database, but only touches users whose email starts with this prefix.
const PREFIX = `e2e-${Date.now()}-`;
let counter = 0;
const newUser = () => ({
  email: `${PREFIX}${++counter}@example.com`,
  password: 'password1',
  displayName: 'Sara',
});

// Reads one cookie value from a response's Set-Cookie headers.
const setCookies = (res: request.Response) =>
  ([] as string[]).concat(res.headers['set-cookie'] ?? []);
const cookieValue = (res: request.Response, name: string) =>
  setCookies(res)
    .find((c) => c.startsWith(`${name}=`))
    ?.split(';')[0]
    .slice(name.length + 1);

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
    await app.close();
  });

  // An agent keeps cookies between requests, like a browser.
  const agent = () => request.agent(app.getHttpServer());

  it('register sets three httpOnly cookies and never returns the hash', async () => {
    const res = await agent().post('/api/v1/auth/register').send(newUser());
    expect(res.status).toBe(201);
    expect(res.body.passwordHash).toBeUndefined();
    for (const name of ['relay_access', 'relay_refresh', 'relay_session']) {
      const header = setCookies(res).find((c) => c.startsWith(`${name}=`));
      expect(header).toMatch(/HttpOnly/);
      expect(header).toMatch(/SameSite=Lax/);
    }
    expect(setCookies(res).find((c) => c.startsWith('relay_refresh='))).toMatch(
      /Path=\/api\/v1\/auth/,
    );
  });

  it('/auth/me needs the cookie', async () => {
    const browser = agent();
    const user = newUser();
    await browser.post('/api/v1/auth/register').send(user).expect(201);
    const me = await browser.get('/api/v1/auth/me').expect(200);
    expect(me.body.email).toBe(user.email);
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
  });

  it('login: right password 200, wrong password and duplicate register fail', async () => {
    const user = newUser();
    await agent().post('/api/v1/auth/register').send(user).expect(201);
    await agent().post('/api/v1/auth/register').send(user).expect(409);
    await agent()
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password })
      .expect(200);
    await agent()
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: 'wrong-password' })
      .expect(401);
  });

  it('refresh rotates; replaying the old token later signs out everywhere', async () => {
    const browser = agent();
    const registered = await browser
      .post('/api/v1/auth/register')
      .send(newUser())
      .expect(201);
    const oldRefresh = cookieValue(registered, 'relay_refresh');

    const refreshed = await browser.post('/api/v1/auth/refresh').expect(204);
    expect(cookieValue(refreshed, 'relay_refresh')).not.toBe(oldRefresh);
    await browser.get('/api/v1/auth/me').expect(200);

    // Pretend the rotation happened long ago, then an attacker replays the old token.
    await prisma.session.updateMany({
      where: { user: { email: { startsWith: PREFIX } } },
      data: { rotatedAt: new Date(Date.now() - 60_000) },
    });
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', `relay_refresh=${oldRefresh}`)
      .expect(401);
    await browser.get('/api/v1/auth/me').expect(401); // the real user is out too
  });

  it('logout ends the session', async () => {
    const browser = agent();
    await browser.post('/api/v1/auth/register').send(newUser()).expect(201);
    await browser.post('/api/v1/auth/logout').expect(204);
    await browser.get('/api/v1/auth/me').expect(401);
  });

  it('blocks a POST from a foreign website (CSRF)', async () => {
    await agent()
      .post('/api/v1/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: 'a@example.com', password: 'x' })
      .expect(403);
    await agent()
      .post('/api/v1/auth/register')
      .set('Origin', 'http://localhost:3000')
      .send(newUser())
      .expect(201);
  });

  it('rejects an invalid body and unknown fields', async () => {
    await agent()
      .post('/api/v1/auth/register')
      .send({ email: 'nope', password: 'short', displayName: '' })
      .expect(400);
    await agent()
      .post('/api/v1/auth/login')
      .send({ email: 'a@example.com', password: 'x', extra: 1 })
      .expect(400);
  });

  it('lists no OAuth providers when their keys are empty', () =>
    request(app.getHttpServer())
      .get('/api/v1/auth/providers')
      .expect(200)
      .expect([]));
});
