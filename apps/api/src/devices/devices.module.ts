import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ContactsModule } from '../contacts/contacts.module.js';
import { DevicesController } from './devices.controller.js';
import { DevicesService } from './devices.service.js';
import { KeyPackageValidator } from './key-package-validator.js';
import { UserDevicesController } from './user-devices.controller.js';

// The MLS directory: devices, public keys and KeyPackages (Phase 3 of BACKEND_ROADMAP.md).
@Module({
  imports: [AuthModule, ContactsModule],
  controllers: [DevicesController, UserDevicesController],
  providers: [DevicesService, KeyPackageValidator],
  exports: [DevicesService],
})
export class DevicesModule {}
