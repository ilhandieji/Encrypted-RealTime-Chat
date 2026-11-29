import { Injectable } from '@nestjs/common';
import type { Server } from 'socket.io';

// Room names. A socket joins its user's, device's and session's room on connect.
export const userRoom = (id: string) => `user:${id}`;
export const deviceRoom = (id: string) => `device:${id}`;
export const sessionRoom = (id: string) => `session:${id}`;

/**
 * Sends events to connected browsers. Services call this after they change something;
 * the gateway hands over the Socket.IO server when it starts. Events carry no message
 * content: encrypted envelopes are still fetched over HTTP.
 */
@Injectable()
export class RealtimeService {
  private server?: Server;

  attach(server: Server) {
    this.server = server;
  }

  toUsers(userIds: string[], event: string, data?: unknown) {
    if (userIds.length)
      this.server?.to(userIds.map(userRoom)).emit(event, data);
  }

  toDevices(deviceIds: string[], event: string, data?: unknown) {
    if (deviceIds.length)
      this.server?.to(deviceIds.map(deviceRoom)).emit(event, data);
  }

  /** After logout or revoke: close those sockets right away. */
  disconnect(room: string) {
    this.server?.in(room).disconnectSockets(true);
  }
}
