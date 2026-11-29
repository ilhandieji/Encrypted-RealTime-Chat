import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { RelayIoAdapter } from './../src/realtime/relay-io.adapter.js';
import { mlsDevice } from './helpers/mls-client.js';

const PREFIX = `e2e-rt-${Date.now()}-`;
const ORIGIN = 'http://localhost:3000';

describe('Realtime (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let url: string;
  let counter = 0;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    app.useWebSocketAdapter(new RelayIoAdapter(app));
    await app.listen(0);
    const server = app.getHttpServer() as unknown as { address(): AddressInfo };
    url = `http://127.0.0.1:${server.address().port}`;
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    sockets.forEach((s) => s.disconnect());
    await prisma.user.deleteMany({ where: { email: { startsWith: PREFIX } } });
    await prisma.conversation.deleteMany({ where: { members: { none: {} } } });
    await app.close();
  });

  async function person() {
    const agent = request.agent(app.getHttpServer());
    const res = await agent
      .post('/api/v1/auth/register')
      .send({
        email: `${PREFIX}${++counter}@example.com`,
        password: 'password1',
        displayName: `R${counter}`,
      })
      .expect(201);
    const cookie = ([] as string[])
      .concat(res.headers['set-cookie'])
      .map((c) => c.split(';')[0])
      .join('; ');
    return {
      agent,
      cookie,
      id: res.body.id as string,
      username: res.body.username as string,
    };
  }

  /** Opens a socket; resolves with "ready" or "unauthorized". */
  function connect(cookie: string, origin = ORIGIN, token?: string) {
    const socket = io(url, {
      path: '/api/v1/socket',
      transports: ['websocket'],
      extraHeaders: { cookie, origin },
      auth: token ? { token } : {},
      reconnection: false,
    });
    sockets.push(socket);
    const result = new Promise<'ready' | 'unauthorized'>((resolve) => {
      socket.once('ready', () => resolve('ready'));
      socket.once('unauthorized', () => resolve('unauthorized'));
    });
    return { socket, result };
  }

  const next = <T>(
    socket: Socket,
    event: string,
    match: (data: T) => boolean = () => true,
  ) =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`no "${event}" event`)),
        5000,
      );
      const handler = (data: T) => {
        if (!match(data)) return;
        clearTimeout(timer);
        socket.off(event, handler);
        resolve(data);
      };
      socket.on(event, handler);
    });

  it('refuses sockets without a session or from a foreign website', async () => {
    expect(await connect('').result).toBe('unauthorized');
    const a = await person();
    expect(await connect(a.cookie, 'https://evil.example').result).toBe(
      'unauthorized',
    );
    expect(await connect(a.cookie).result).toBe('ready');
  });

  it('accepts a socket-only token instead of cookies (web proxied on another domain)', async () => {
    const a = await person();
    await request(app.getHttpServer())
      .get('/api/v1/auth/socket-token')
      .expect(401);
    const res = await a.agent.get('/api/v1/auth/socket-token').expect(200);
    const token = res.body.token as string;
    expect(await connect('', ORIGIN, token).result).toBe('ready');
    expect(await connect('', 'https://evil.example', token).result).toBe(
      'unauthorized',
    );

    // A socket token is not an access token, and an access token is not a socket token.
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('cookie', `relay_access=${token}`)
      .expect(401);
    const access = /relay_access=([^;]+)/.exec(a.cookie)?.[1] ?? '';
    expect(await connect('', ORIGIN, access).result).toBe('unauthorized');
  });

  it('pushes a contact request to the other person (without their email)', async () => {
    const a = await person();
    const b = await person();
    const { socket, result } = connect(b.cookie);
    await result;
    const event = next<{
      contact: { userId: string; status: string };
      user: object;
    }>(socket, 'contact');
    await a.agent
      .post('/api/v1/contacts/requests')
      .send({ username: b.username })
      .expect(201);
    const data = await event;
    expect(data.contact).toMatchObject({ userId: a.id, status: 'incoming' });
    expect(JSON.stringify(data)).not.toContain('@example.com');
  });

  it('friends see each other come online and go offline', async () => {
    const a = await person();
    const b = await person();
    await a.agent
      .post('/api/v1/contacts/requests')
      .send({ username: b.username })
      .expect(201);
    await b.agent.post(`/api/v1/contacts/requests/${a.id}/accept`).expect(200);
    const bSocket = connect(b.cookie);
    await bSocket.result;

    const online = next<{ userId: string; presence: string }>(
      bSocket.socket,
      'presence',
      (d) => d.userId === a.id,
    );
    const aSocket = connect(a.cookie);
    await aSocket.result;
    expect((await online).presence).toBe('online');

    const offline = next<{
      userId: string;
      presence: string;
      lastSeenAt: string | null;
    }>(
      bSocket.socket,
      'presence',
      (d) => d.userId === a.id && d.presence === 'offline',
    );
    aSocket.socket.disconnect();
    expect((await offline).lastSeenAt).toBeTruthy();
  });

  it('wakes the recipient device when an encrypted envelope arrives', async () => {
    const a = await person();
    const b = await person();
    await a.agent
      .post('/api/v1/contacts/requests')
      .send({ username: b.username })
      .expect(201);
    await b.agent.post(`/api/v1/contacts/requests/${a.id}/accept`).expect(200);
    const devices: Record<string, string> = {};
    const mls: Record<string, Awaited<ReturnType<typeof mlsDevice>>> = {};
    for (const [name, p] of Object.entries({ a, b })) {
      mls[name] = await mlsDevice();
      const device = await p.agent
        .post('/api/v1/devices')
        .send({ name, signaturePublicKey: mls[name].publicKeyText })
        .expect(201);
      devices[name] = device.body.id;
      mls[name].setIds(p.id, device.body.id);
      await p.agent
        .post(`/api/v1/devices/${device.body.id}/key-packages`)
        .send({ keyPackages: await mls[name].keyPackageTexts(2) })
        .expect(201);
    }
    // B's socket connects after its session is linked to its device.
    const bSocket = connect(b.cookie);
    await bSocket.result;
    const woke = next(bSocket.socket, 'envelopes');

    const claimed = await a.agent
      .post(`/api/v1/users/${b.id}/key-packages/claim`)
      .send({})
      .expect(201);
    const groupId = randomBytes(16).toString('base64url');
    const { epoch, welcome } = await mls.a.createGroup(groupId, [
      claimed.body[0].keyPackage,
    ]);
    await a.agent
      .post('/api/v1/conversations')
      .send({
        kind: 'direct',
        memberIds: [b.id],
        groupId,
        epoch,
        welcome,
        deviceIds: [devices.b],
      })
      .expect(201);
    await woke;
  });

  it('relays an encrypted typing signal to the other devices of the conversation only', async () => {
    const a = await person();
    const b = await person();
    const stranger = await person();
    await a.agent
      .post('/api/v1/contacts/requests')
      .send({ username: b.username })
      .expect(201);
    await b.agent.post(`/api/v1/contacts/requests/${a.id}/accept`).expect(200);
    const devices: Record<string, string> = {};
    const mls: Record<string, Awaited<ReturnType<typeof mlsDevice>>> = {};
    for (const [name, p] of Object.entries({ a, b, stranger })) {
      mls[name] = await mlsDevice();
      const device = await p.agent
        .post('/api/v1/devices')
        .send({ name, signaturePublicKey: mls[name].publicKeyText })
        .expect(201);
      devices[name] = device.body.id;
      mls[name].setIds(p.id, device.body.id);
      await p.agent
        .post(`/api/v1/devices/${device.body.id}/key-packages`)
        .send({ keyPackages: await mls[name].keyPackageTexts(2) })
        .expect(201);
    }
    const claimed = await a.agent
      .post(`/api/v1/users/${b.id}/key-packages/claim`)
      .send({})
      .expect(201);
    const groupId = randomBytes(16).toString('base64url');
    const { epoch, welcome } = await mls.a.createGroup(groupId, [
      claimed.body[0].keyPackage,
    ]);
    const conv = await a.agent
      .post('/api/v1/conversations')
      .send({
        kind: 'direct',
        memberIds: [b.id],
        groupId,
        epoch,
        welcome,
        deviceIds: [devices.b],
      })
      .expect(201);

    const aSocket = connect(a.cookie);
    const bSocket = connect(b.cookie);
    const strangerSocket = connect(stranger.cookie);
    await Promise.all([aSocket.result, bSocket.result, strangerSocket.result]);
    const payload = await mls.a.encrypt(
      groupId,
      JSON.stringify({ k: 'typing', on: true }),
    );
    const relayed = next<{ conversationId: string; payload: string }>(
      bSocket.socket,
      'typing',
    );
    let strangerGotIt = false;
    strangerSocket.socket.on('typing', () => (strangerGotIt = true));
    // A stranger (not in the group) cannot inject typing signals either.
    strangerSocket.socket.emit('typing', {
      conversationId: conv.body.id,
      payload,
    });
    aSocket.socket.emit('typing', { conversationId: conv.body.id, payload });
    expect(await relayed).toEqual({ conversationId: conv.body.id, payload });
    expect(strangerGotIt).toBe(false);
    // Typing is never stored.
    expect(
      await prisma.envelope.count({
        where: { conversationId: conv.body.id, kind: 'application' },
      }),
    ).toBe(0);
  });

  it("logging out closes that browser's sockets", async () => {
    const a = await person();
    const { socket, result } = connect(a.cookie);
    await result;
    const closed = new Promise<void>((resolve) =>
      socket.once('disconnect', () => resolve()),
    );
    await a.agent.post('/api/v1/auth/logout').expect(204);
    await closed;
  });
});
