import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { mlsDevice } from './helpers/mls-client.js';

const PREFIX = `e2e-conv-${Date.now()}-`;
const newGroupId = () => randomBytes(16).toString('base64url');

describe('Encrypted conversations (e2e)', () => {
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
    // Conversations whose members were all deleted.
    await prisma.conversation.deleteMany({ where: { members: { none: {} } } });
    await app.close();
  });

  // A user on one browser with a registered device and 5 KeyPackages on the server.
  async function person() {
    const agent = request.agent(app.getHttpServer());
    const email = `${PREFIX}${++counter}@example.com`;
    const me = await agent
      .post('/api/v1/auth/register')
      .send({ email, password: 'password1', displayName: `C${counter}` })
      .expect(201);
    const mls = await mlsDevice();
    const device = await agent
      .post('/api/v1/devices')
      .send({ name: 'Node', signaturePublicKey: mls.publicKeyText })
      .expect(201);
    mls.setIds(me.body.id, device.body.id);
    await agent
      .post(`/api/v1/devices/${device.body.id}/key-packages`)
      .send({ keyPackages: await mls.keyPackageTexts(5) })
      .expect(201);
    return {
      agent,
      mls,
      id: me.body.id as string,
      username: me.body.username as string,
      deviceId: device.body.id as string,
    };
  }
  type Person = Awaited<ReturnType<typeof person>>;

  async function befriend(a: Person, b: Person) {
    await a.agent
      .post('/api/v1/contacts/requests')
      .send({ username: b.username })
      .expect(201);
    await b.agent.post(`/api/v1/contacts/requests/${a.id}/accept`).expect(200);
  }

  // A starts a conversation with `others`: claim their KeyPackages, build the MLS group.
  async function start(
    a: Person,
    others: Person[],
    kind: 'direct' | 'group' = 'direct',
  ) {
    const claimed: Array<{ deviceId: string; keyPackage: string }> = [];
    for (const o of others) {
      const res = await a.agent
        .post(`/api/v1/users/${o.id}/key-packages/claim`)
        .send({})
        .expect(201);
      claimed.push(...res.body);
    }
    const groupId = newGroupId();
    const { epoch, welcome } = await a.mls.createGroup(
      groupId,
      claimed.map((c) => c.keyPackage),
    );
    const res = await a.agent
      .post('/api/v1/conversations')
      .send({
        kind,
        memberIds: others.map((o) => o.id),
        groupId,
        epoch,
        welcome,
        deviceIds: claimed.map((c) => c.deviceId),
      })
      .expect(201);
    return { id: res.body.id as string, groupId, epoch };
  }

  const inbox = async (p: Person) =>
    (await p.agent.get('/api/v1/envelopes').expect(200)).body as Array<{
      id: string;
      kind: string;
      payload: string;
      conversationId: string;
    }>;

  it('two people exchange an end-to-end encrypted message; the server only stores ciphertext until ack', async () => {
    const a = await person();
    const b = await person();
    await befriend(a, b);
    const conv = await start(a, [b]);

    const [welcome] = await inbox(b);
    expect(welcome.kind).toBe('welcome');
    expect(await b.mls.join(welcome.payload)).toBe(conv.groupId);
    await b.agent
      .post('/api/v1/envelopes/ack')
      .send({ ids: [welcome.id] })
      .expect(200);

    const payload = await a.mls.encrypt(
      conv.groupId,
      'hello, only you can read this',
    );
    await a.agent
      .post(`/api/v1/conversations/${conv.id}/messages`)
      .send({ payload })
      .expect(201);

    const stored = await prisma.envelope.findMany({
      where: { conversationId: conv.id },
    });
    expect(stored).toHaveLength(1);
    expect(Buffer.from(stored[0].payload).toString('utf8')).not.toContain(
      'hello',
    );

    const [message] = await inbox(b);
    expect(await b.mls.process(conv.groupId, message.payload)).toBe(
      'hello, only you can read this',
    );
    await b.agent
      .post('/api/v1/envelopes/ack')
      .send({ ids: [message.id] })
      .expect(200);
    expect(await inbox(b)).toEqual([]);
    expect(
      await prisma.envelope.count({ where: { conversationId: conv.id } }),
    ).toBe(0);

    // and back
    const reply = await b.mls.encrypt(conv.groupId, 'got it');
    await b.agent
      .post(`/api/v1/conversations/${conv.id}/messages`)
      .send({ payload: reply })
      .expect(201);
    const [back] = await inbox(a);
    expect(await a.mls.process(conv.groupId, back.payload)).toBe('got it');

    const list = await a.agent.get('/api/v1/conversations').expect(200);
    expect(list.body.conversations[0]).toMatchObject({
      id: conv.id,
      kind: 'direct',
      memberIds: expect.arrayContaining([a.id, b.id]),
    });
    expect(JSON.stringify(list.body)).not.toContain('@example.com');
  });

  it('one direct chat per pair; only contacts; only members can send', async () => {
    const a = await person();
    const b = await person();
    const stranger = await person();
    await befriend(a, b);
    const conv = await start(a, [b]);

    const groupId = newGroupId();
    const more = await a.agent
      .post(`/api/v1/users/${b.id}/key-packages/claim`)
      .send({})
      .expect(201);
    const again = await a.mls.createGroup(groupId, [more.body[0].keyPackage]);
    const dup = await a.agent
      .post('/api/v1/conversations')
      .send({
        kind: 'direct',
        memberIds: [b.id],
        groupId,
        epoch: again.epoch,
        welcome: again.welcome,
        deviceIds: [],
      })
      .expect(409);
    expect(dup.body.conversationId).toBe(conv.id);

    await stranger.agent
      .post('/api/v1/conversations')
      .send({
        kind: 'direct',
        memberIds: [a.id],
        groupId: newGroupId(),
        epoch: 1,
        welcome: again.welcome,
        deviceIds: [],
      })
      .expect(403);
    await stranger.agent
      .post(`/api/v1/conversations/${conv.id}/messages`)
      .send({ payload: 'AAAA' })
      .expect(404);
  });

  it('refuses garbage and messages made for another conversation', async () => {
    const a = await person();
    const b = await person();
    const c = await person();
    await befriend(a, b);
    await befriend(a, c);
    const ab = await start(a, [b]);
    const ac = await start(a, [c]);
    await a.agent
      .post(`/api/v1/conversations/${ab.id}/messages`)
      .send({ payload: 'bm90LW1scw' })
      .expect(400);
    const forAc = await a.mls.encrypt(ac.groupId, 'meant for c');
    await a.agent
      .post(`/api/v1/conversations/${ab.id}/messages`)
      .send({ payload: forAc })
      .expect(400);
  });

  it('commits are ordered by epoch: the second commit on the same epoch gets 409', async () => {
    const a = await person();
    const b = await person();
    await befriend(a, b);
    const conv = await start(a, [b]);
    const [welcome] = await inbox(b);
    await b.mls.join(welcome.payload);
    await b.agent
      .post('/api/v1/envelopes/ack')
      .send({ ids: [welcome.id] })
      .expect(200);

    const fromA = await a.mls.updateCommit(conv.groupId);
    const fromB = await b.mls.updateCommit(conv.groupId);
    const won = await a.agent
      .post(`/api/v1/conversations/${conv.id}/commits`)
      .send({
        epoch: fromA.epoch,
        commit: fromA.commit,
        added: [],
        removed: [],
      })
      .expect(200);
    expect(won.body.epoch).toBe(fromA.epoch + 1);
    fromA.apply();
    await b.agent
      .post(`/api/v1/conversations/${conv.id}/commits`)
      .send({
        epoch: fromB.epoch,
        commit: fromB.commit,
        added: [],
        removed: [],
      })
      .expect(409);

    // B catches up by processing A's commit, then messages still work.
    const [commit] = await inbox(b);
    expect(commit.kind).toBe('commit');
    await b.mls.process(conv.groupId, commit.payload);
    const msg = await a.mls.encrypt(conv.groupId, 'new epoch');
    await a.agent
      .post(`/api/v1/conversations/${conv.id}/messages`)
      .send({ payload: msg })
      .expect(201);
    const inboxB = await inbox(b);
    expect(
      await b.mls.process(conv.groupId, inboxB[inboxB.length - 1].payload),
    ).toBe('new epoch');
  });

  it('a group member can leave; their devices stop receiving it', async () => {
    const a = await person();
    const b = await person();
    const c = await person();
    await befriend(a, b);
    await befriend(a, c);
    const conv = await start(a, [b, c], 'group');
    await c.agent
      .delete(`/api/v1/conversations/${conv.id}/members/me`)
      .expect(204);
    expect(
      (await c.agent.get('/api/v1/conversations').expect(200)).body
        .conversations,
    ).toEqual([]);
    const devices = await a.agent
      .get(`/api/v1/conversations/${conv.id}/devices`)
      .expect(200);
    expect(devices.body.inGroup).not.toContain(c.deviceId);
    expect(
      devices.body.desired.map((d: { userId: string }) => d.userId),
    ).not.toContain(c.id);
    await c.agent
      .post(`/api/v1/conversations/${conv.id}/messages`)
      .send({ payload: 'AAAA' })
      .expect(404);
  });
});
