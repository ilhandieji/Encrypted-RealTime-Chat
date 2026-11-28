import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

const PREFIX = `e2e-contacts-${Date.now()}-`;

type Agent = ReturnType<typeof request.agent>;
interface Person {
  agent: Agent;
  id: string;
  username: string;
  email: string;
}

describe('Contacts (e2e)', () => {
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

  async function person(): Promise<Person> {
    const agent = request.agent(app.getHttpServer());
    const email = `${PREFIX}${++counter}@example.com`;
    const res = await agent
      .post('/api/v1/auth/register')
      .send({ email, password: 'password1', displayName: `P${counter}` })
      .expect(201);
    return { agent, email, id: res.body.id, username: res.body.username };
  }

  const statusOf = async (p: Person, otherId: string) => {
    const res = await p.agent.get('/api/v1/contacts').expect(200);
    return (
      res.body.contacts as Array<{ userId: string; status: string }>
    ).find((c) => c.userId === otherId)?.status;
  };

  it("request → accept makes both sides friends; friends see each other's bio", async () => {
    const a = await person();
    const b = await person();
    await b.agent
      .patch('/api/v1/me')
      .send({ about: 'hello from b' })
      .expect(200);

    const sent = await a.agent
      .post('/api/v1/contacts/requests')
      .send({ username: b.username })
      .expect(201);
    expect(sent.body.contact.status).toBe('outgoing');
    expect(sent.body.user.about).toBe('');
    expect(await statusOf(b, a.id)).toBe('incoming');
    await a.agent
      .post('/api/v1/contacts/requests')
      .send({ username: b.username })
      .expect(409);

    const accepted = await b.agent
      .post(`/api/v1/contacts/requests/${a.id}/accept`)
      .expect(200);
    expect(accepted.body.contact.status).toBe('friend');
    expect(await statusOf(a, b.id)).toBe('friend');

    const list = await a.agent.get('/api/v1/contacts').expect(200);
    expect(list.body.users[0].about).toBe('hello from b');
    expect(JSON.stringify(list.body)).not.toContain(b.email);

    const boot = await a.agent.get('/api/v1/me/bootstrap').expect(200);
    expect(boot.body.contacts).toHaveLength(1);
  });

  it('a mutual request is accepted automatically', async () => {
    const a = await person();
    const b = await person();
    await a.agent
      .post('/api/v1/contacts/requests')
      .send({ username: b.username })
      .expect(201);
    const res = await b.agent
      .post('/api/v1/contacts/requests')
      .send({ username: a.username })
      .expect(201);
    expect(res.body.contact.status).toBe('friend');
  });

  it('decline, cancel and remove delete both sides', async () => {
    const a = await person();
    const b = await person();
    await a.agent
      .post('/api/v1/contacts/requests')
      .send({ username: b.username })
      .expect(201);
    await b.agent.post(`/api/v1/contacts/requests/${a.id}/decline`).expect(204);
    expect(await statusOf(a, b.id)).toBeUndefined();

    await a.agent
      .post('/api/v1/contacts/requests')
      .send({ username: b.username })
      .expect(201);
    await a.agent.delete(`/api/v1/contacts/${b.id}`).expect(204); // cancel
    expect(await statusOf(b, a.id)).toBeUndefined();

    await b.agent.post(`/api/v1/contacts/requests/${a.id}/accept`).expect(404);
  });

  it('blocking hides me from them and stops requests; unblock restores lookup', async () => {
    const a = await person();
    const b = await person();
    await a.agent
      .post('/api/v1/contacts/requests')
      .send({ username: b.username })
      .expect(201);
    await b.agent.post(`/api/v1/contacts/requests/${a.id}/accept`).expect(200);

    const blocked = await a.agent.post(`/api/v1/blocks/${b.id}`).expect(200);
    expect(blocked.body.contact.status).toBe('blocked');
    expect(await statusOf(b, a.id)).toBeUndefined(); // their friendship is gone

    await b.agent.get(`/api/v1/users/${a.username}`).expect(404);
    await b.agent
      .post('/api/v1/contacts/requests')
      .send({ username: a.username })
      .expect(404);
    await a.agent
      .post('/api/v1/contacts/requests')
      .send({ username: b.username })
      .expect(409); // unblock first

    await a.agent.delete(`/api/v1/blocks/${b.id}`).expect(204);
    await b.agent.get(`/api/v1/users/${a.username}`).expect(200);
    await a.agent.delete(`/api/v1/blocks/${b.id}`).expect(404);
  });

  it('respects "nobody may send me requests" and cannot add yourself', async () => {
    const a = await person();
    const b = await person();
    await b.agent
      .patch('/api/v1/me/privacy')
      .send({ contactRequests: 'nobody' })
      .expect(200);
    await a.agent
      .post('/api/v1/contacts/requests')
      .send({ username: b.username })
      .expect(403);
    await a.agent
      .post('/api/v1/contacts/requests')
      .send({ username: a.username })
      .expect(400);
  });
});
