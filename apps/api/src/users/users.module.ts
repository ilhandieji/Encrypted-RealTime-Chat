import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ContactsModule } from '../contacts/contacts.module.js';
import { MeController } from './me.controller.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

// Importing AuthModule gives this module AccessTokenGuard and the services it needs;
// ContactsModule gives ContactsService (block checks, contacts in the bootstrap).
@Module({
  imports: [AuthModule, ContactsModule],
  controllers: [MeController, UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
