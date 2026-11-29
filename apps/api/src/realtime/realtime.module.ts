import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PresenceNotifier } from './presence-notifier.js';
import { PresenceService } from './presence.service.js';
import { RealtimeGateway } from './realtime.gateway.js';
import { RealtimeService } from './realtime.service.js';

// @Global: any service can inject RealtimeService / PresenceService to push events.
@Global()
@Module({
  imports: [AuthModule],
  providers: [
    RealtimeGateway,
    RealtimeService,
    PresenceService,
    PresenceNotifier,
  ],
  exports: [RealtimeService, PresenceService, PresenceNotifier],
})
export class RealtimeModule {}
