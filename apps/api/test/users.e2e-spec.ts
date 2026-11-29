import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

const PREFIX = `e2e-users-${Date.now()}-`;

describe('Me and users (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let counter = 0;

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

  // A signed-in browser (agent keeps the cookies).
  async function signedIn() {
    const agent = request.agent(app.getHttpServer());
    const email = `${PREFIX}${++counter}@example.com`;
    const res = await agent
      .post('/api/v1/auth/register')
      .send({ email, password: 'password1', displayName: 'Sara' })
      .expect(201);
    return { agent, email, me: res.body as { username: string } };
  }

  it('requires sign-in', () =>
    request(app.getHttpServer()).get('/api/v1/me').expect(401));

  it('register creates a username; /me includes my own email', async () => {
    const { agent, email, me } = await signedIn();
    expect(me.username).toMatch(/^[a-z0-9_.]{3,20}$/);
    const res = await agent.get('/api/v1/me').expect(200);
    expect(res.body).toMatchObject({
      email,
      displayName: 'Sara',
      presence: 'online',
    });
  });

  it('updates the profile; a taken username is 409, a bad one 400', async () => {
    const a = await signedIn();
    const b = await signedIn();
    const username = `u${Date.now().toString(36)}`.slice(0, 20);
    const res = await a.agent
      .patch('/api/v1/me')
      .send({
        username,
        displayName: 'Sara K',
        about: 'hello',
        avatarColor: 'teal',
      })
      .expect(200);
    expect(res.body).toMatchObject({
      username,
      about: 'hello',
      avatarColor: 'teal',
    });
    await b.agent.patch('/api/v1/me').send({ username }).expect(409);
    await b.agent
      .patch('/api/v1/me')
      .send({ username: 'Bad Name!' })
      .expect(400);
    await b.agent.patch('/api/v1/me').send({ email: 'x@y.z' }).expect(400);
  });

  it('presence and privacy settings are saved', async () => {
    const { agent } = await signedIn();
    const me = await agent
      .patch('/api/v1/me/presence')
      .send({ preference: 'invisible' })
      .expect(200);
    expect(me.body).toMatchObject({
      presence: 'offline',
      presencePreference: 'invisible',
    });
    await agent
      .patch('/api/v1/me/privacy')
      .send({ readReceipts: false, lastSeen: 'nobody' })
      .expect(200);
    const privacy = await agent.get('/api/v1/me/privacy').expect(200);
    expect(privacy.body).toEqual({
      readReceipts: false,
      lastSeen: 'nobody',
      contactRequests: 'everyone',
    });
    await agent
      .patch('/api/v1/me/privacy')
      .send({ lastSeen: 'friends' })
      .expect(400);
  });

  it('looking up another user never shows their email', async () => {
    const a = await signedIn();
    const b = await signedIn();
    const res = await a.agent.get(`/api/v1/users/${b.me.username}`).expect(200);
    expect(res.body.username).toBe(b.me.username);
    expect(JSON.stringify(res.body)).not.toContain(b.email);
    await a.agent.get('/api/v1/users/does.not.exist').expect(404);
  });

  it('export contains my account data, no messages, no other emails', async () => {
    const { agent, email } = await signedIn();
    const res = await agent.get('/api/v1/me/export').expect(200);
    expect(res.body.profile.email).toBe(email);
    expect(res.body.sessions).toEqual([
      expect.objectContaining({ current: true }),
    ]);
    expect(res.body).toHaveProperty('devices');
    expect(res.body).not.toHaveProperty('messages');
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|refreshHash/);
  });

  it('bootstrap returns me, privacy and empty lists', async () => {
    const { agent } = await signedIn();
    const res = await agent.get('/api/v1/me/bootstrap').expect(200);
    expect(res.body).toMatchObject({
      users: [],
      contacts: [],
      chats: [],
      messages: [],
      privacy: { readReceipts: true },
    });
    expect(res.body.me.email).toContain(PREFIX);
  });
});
