import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { corsOrigins } from '../app.setup.js';
import { ACCESS_COOKIE } from '../auth/auth.constants.js';
import { SessionService } from '../auth/session.service.js';
import { TokenService } from '../auth/token.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PresenceNotifier } from './presence-notifier.js';
import { PRESENCE_HEARTBEAT_MS, PresenceService } from './presence.service.js';
import {
  deviceRoom,
  RealtimeService,
  sessionRoom,
  userRoom,
} from './realtime.service.js';

interface SocketData {
  userId: string;
  sessionId: string;
  deviceId: string | null;
  lastTypingAt?: number;
}

const MAX_TYPING_BYTES = 4096;
const TYPING_INTERVAL_MS = 1000;

function readCookie(header: string | undefined, name: string) {
  for (const part of (header ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return decodeURIComponent(value.join('='));
  }
  return undefined;
}

/**
 * A gateway is the WebSocket version of a controller. Browsers connect to
 * ws(s)://<api>/api/v1/socket; the httpOnly access cookie (or, across domains, a
 * short socket token) is checked here exactly like AccessTokenGuard does for HTTP.
 */
@WebSocketGateway({ path: '/api/v1/socket' })
export class RealtimeGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly origins: Set<string>;

  constructor(
    private readonly tokens: TokenService,
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly presence: PresenceNotifier,
    private readonly presenceStore: PresenceService,
    config: ConfigService,
  ) {
    this.origins = new Set(corsOrigins(config));
  }

  // Called once when the Socket.IO server exists.
  afterInit(server: Server) {
    this.realtime.attach(server);
    // Keep this instance's sockets marked as connected (see PresenceService).
    setInterval(() => {
      const sockets = [...server.sockets.sockets.values()]
        .map((s) => ({
          userId: (s.data as SocketData | undefined)?.userId,
          socketId: s.id,
        }))
        .filter((s): s is { userId: string; socketId: string } => !!s.userId);
      void this.presenceStore.heartbeat(sockets).catch(() => undefined);
    }, PRESENCE_HEARTBEAT_MS).unref();
  }

  async handleConnection(socket: Socket) {
    const { headers } = socket.handshake;
    // Cross-site WebSocket hijacking: a foreign page could open a socket with our cookies.
    if (headers.origin && !this.origins.has(headers.origin))
      return this.reject(socket);

    // Same domain as the web app: the access cookie. Different domain (web proxied by
    // Vercel, socket straight to the API host): the short socket token in `auth`.
    const auth = socket.handshake.auth as { token?: unknown } | undefined;
    const payload =
      (await this.tokens.verifyAccess(
        readCookie(headers.cookie, ACCESS_COOKIE),
      )) ?? (await this.tokens.verifySocket(auth?.token));
    if (!payload || !(await this.sessions.isActive(payload.sid)))
      return this.reject(socket);
    const session = await this.prisma.session.findUnique({
      where: { id: payload.sid },
    });

    const data: SocketData = {
      userId: payload.sub,
      sessionId: payload.sid,
      deviceId: session?.deviceId ?? null,
    };
    socket.data = data;
    await socket.join([userRoom(data.userId), sessionRoom(data.sessionId)]);
    if (data.deviceId) await socket.join(deviceRoom(data.deviceId));
    await this.presence.connected(data.userId, socket.id);
    socket.emit('ready');
  }

  async handleDisconnect(socket: Socket) {
    const data = socket.data as SocketData | undefined;
    if (data?.userId) await this.presence.disconnected(data.userId, socket.id);
  }

  // The client tells us why we refused it, so it can refresh its token and retry.
  private reject(socket: Socket) {
    socket.emit('unauthorized');
    socket.disconnect(true);
  }

  /**
   * Typing indicator: an ENCRYPTED MLS message relayed to the other devices of the
   * conversation and never stored. Max one per second per socket.
   */
  @SubscribeMessage('typing')
  async typing(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: { conversationId?: unknown; payload?: unknown },
  ) {
    const data = socket.data as SocketData;
    const now = Date.now();
    if (!data.deviceId || now - (data.lastTypingAt ?? 0) < TYPING_INTERVAL_MS)
      return;
    if (
      typeof body?.conversationId !== 'string' ||
      typeof body.payload !== 'string'
    )
      return;
    if (
      body.payload.length > MAX_TYPING_BYTES ||
      !/^[A-Za-z0-9_-]+$/.test(body.payload)
    )
      return;
    data.lastTypingAt = now;

    const devices = await this.prisma.conversationDevice.findMany({
      where: { conversationId: body.conversationId },
      select: { deviceId: true },
    });
    const ids = devices.map((d) => d.deviceId);
    if (!ids.includes(data.deviceId)) return; // not in this conversation's group
    this.realtime.toDevices(
      ids.filter((id) => id !== data.deviceId),
      'typing',
      { conversationId: body.conversationId, payload: body.payload },
    );
  }
}
