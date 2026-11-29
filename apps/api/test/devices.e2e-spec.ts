import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { configureApp } from './../src/app.setup.js';
import { attachMessage } from './../src/devices/devices.constants.js';
import { testDeviceKeys } from './helpers/test-key-packages.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

const PREFIX = `e2e-devices-${Date.now()}-`;

describe('Devices and key directory (e2e)', () => {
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

  // A user signed in on a browser that registered a device with real keys.
  async function userWithDevice() {
    const agent = request.agent(app.getHttpServer());
    const email = `${PREFIX}${++counter}@example.com`;
    const password = 'password1';
    const me = await agent
      .post('/api/v1/auth/register')
      .send({ email, password, displayName: `D${counter}` })
      .expect(201);
    const keys = await testDeviceKeys();
    const device = await agent
      .post('/api/v1/devices')
      .send({ name: 'Test browser', signaturePublicKey: keys.publicKeyText })
      .expect(201);
    const userId: string = me.body.id;
    const deviceId: string = device.body.id;
    return {
      agent,
      email,
      password,
      userId,
      username: me.body.username as string,
      deviceId,
      keys,
      kp: () => keys.keyPackageText(userId, deviceId),
    };
  }

  it('register links this session; upload valid KeyPackages', async () => {
    const u = await userWithDevice();
    const list = await u.agent.get('/api/v1/devices').expect(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).toMatchObject({
      id: u.deviceId,
      current: true,
      keyPackageCount: 0,
    });

    const upload = await u.agent
      .post(`/api/v1/devices/${u.deviceId}/key-packages`)
      .send({
        keyPackages: [await u.kp(), await u.kp(), await u.kp()],
        lastResort: await u.kp(),
      })
      .expect(201);
    expect(upload.body.keyPackageCount).toBe(3);
  });

  it('rejects KeyPackages of another device or key, and uploads from another browser', async () => {
    const u = await userWithDevice();
    const wrong = await u.keys.keyPackageText(u.userId, 'some-other-device');
    await u.agent
      .post(`/api/v1/devices/${u.deviceId}/key-packages`)
      .send({ keyPackages: [wrong] })
      .expect(400);
    const stranger = await testDeviceKeys();
    await u.agent
      .post(`/api/v1/devices/${u.deviceId}/key-packages`)
      .send({
        keyPackages: [await stranger.keyPackageText(u.userId, u.deviceId)],
      })
      .expect(400);
    await u.agent
      .post(`/api/v1/devices/${u.deviceId}/key-packages`)
      .send({ keyPackages: ['not base64!'] })
      .expect(400);

    // Same account signed in on a second browser that has no device yet.
    const second = request.agent(app.getHttpServer());
    await second
      .post('/api/v1/auth/login')
      .send({ email: u.email, password: u.password })
      .expect(200);
    await second
      .post(`/api/v1/devices/${u.deviceId}/key-packages`)
      .send({ keyPackages: [await u.kp()] })
      .expect(403);
  });

  it('friends can read device keys and claim one KeyPackage per device; strangers cannot', async () => {
    const a = await userWithDevice();
    const b = await userWithDevice();
    await b.agent
      .post(`/api/v1/devices/${b.deviceId}/key-packages`)
      .send({ keyPackages: [await b.kp()], lastResort: await b.kp() })
      .expect(201);

    await a.agent.get(`/api/v1/users/${b.userId}/devices`).expect(404);
    await a.agent
      .post(`/api/v1/users/${b.userId}/key-packages/claim`)
      .expect(404);

    await a.agent
      .post('/api/v1/contacts/requests')
      .send({ username: b.username })
      .expect(201);
    await b.agent
      .post(`/api/v1/contacts/requests/${a.userId}/accept`)
      .expect(200);

    const devices = await a.agent
      .get(`/api/v1/users/${b.userId}/devices`)
      .expect(200);
    expect(devices.body).toEqual([
      expect.objectContaining({
        id: b.deviceId,
        signaturePublicKey: b.keys.publicKeyText,
      }),
    ]);

    const first = await a.agent
      .post(`/api/v1/users/${b.userId}/key-packages/claim`)
      .expect(201);
    expect(first.body).toHaveLength(1);
    const left = await b.agent.get('/api/v1/devices').expect(200);
    expect(left.body[0].keyPackageCount).toBe(0); // the one-time package was used up

    // Pool empty: the last-resort package is handed out (and kept).
    const second = await a.agent
      .post(`/api/v1/users/${b.userId}/key-packages/claim`)
      .expect(201);
    const third = await a.agent
      .post(`/api/v1/users/${b.userId}/key-packages/claim`)
      .expect(201);
    expect(second.body[0].keyPackage).toBe(third.body[0].keyPackage);
    expect(second.body[0].keyPackage).not.toBe(first.body[0].keyPackage);
  });

  it('signing in again: the browser re-attaches to its device by signing a challenge', async () => {
    const u = await userWithDevice();
    const again = request.agent(app.getHttpServer());
    await again
      .post('/api/v1/auth/login')
      .send({ email: u.email, password: u.password })
      .expect(200);
    const before = await again.get('/api/v1/devices').expect(200);
    expect(before.body[0].current).toBe(false);

    const timestamp = Date.now();
    const sign = async (ts: number) =>
      Buffer.from(
        await u.keys.sign(
          new TextEncoder().encode(attachMessage(u.userId, u.deviceId, ts)),
        ),
      ).toString('base64url');

    // A signature by another key, or an old one, is refused.
    const stranger = await testDeviceKeys();
    const forged = Buffer.from(
      await stranger.sign(
        new TextEncoder().encode(
          attachMessage(u.userId, u.deviceId, timestamp),
        ),
      ),
    ).toString('base64url');
    await again
      .post(`/api/v1/devices/${u.deviceId}/attach`)
      .send({ timestamp, signature: forged })
      .expect(401);
    const old = timestamp - 10 * 60 * 1000;
    await again
      .post(`/api/v1/devices/${u.deviceId}/attach`)
      .send({ timestamp: old, signature: await sign(old) })
      .expect(401);

    await again
      .post(`/api/v1/devices/${u.deviceId}/attach`)
      .send({ timestamp, signature: await sign(timestamp) })
      .expect(204);
    const after = await again.get('/api/v1/devices').expect(200);
    expect(after.body[0]).toMatchObject({
      current: true,
      hasLastResort: false,
    });
    await again
      .post(`/api/v1/devices/${u.deviceId}/key-packages`)
      .send({ keyPackages: [await u.kp()] })
      .expect(201);
  });

  it('revoking a device signs it out and hides it', async () => {
    const u = await userWithDevice();
    await u.agent.delete(`/api/v1/devices/${u.deviceId}`).expect(204);
    await u.agent.get('/api/v1/auth/me').expect(401);

    const again = request.agent(app.getHttpServer());
    await again
      .post('/api/v1/auth/login')
      .send({ email: u.email, password: u.password })
      .expect(200);
    const list = await again.get('/api/v1/devices').expect(200);
    expect(list.body).toEqual([]);
    // A revoked key can never be registered again.
    await again
      .post('/api/v1/devices')
      .send({ name: 'Again', signaturePublicKey: u.keys.publicKeyText })
      .expect(409);
  });
});
