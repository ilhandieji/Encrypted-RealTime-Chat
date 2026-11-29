import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ContactsModule } from '../contacts/contacts.module.js';
import { ConversationsController } from './conversations.controller.js';
import { ConversationsService } from './conversations.service.js';
import { EnvelopesController } from './envelopes.controller.js';
import { EnvelopesService } from './envelopes.service.js';
import { MlsMessageValidator } from './mls-message-validator.js';

// The encrypted delivery service (Phase 4 of BACKEND_ROADMAP.md).
@Module({
  imports: [AuthModule, ContactsModule],
  controllers: [ConversationsController, EnvelopesController],
  providers: [ConversationsService, EnvelopesService, MlsMessageValidator],
})
export class ConversationsModule {}
