import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { AccessTokenGuard, type AuthUser } from '../auth/access-token.guard.js';
import { AuthCookies } from '../auth/auth-cookies.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { DevicesService } from './devices.service.js';
import { AttachDeviceDto } from './dto/attach-device.dto.js';
import { RegisterDeviceDto } from './dto/register-device.dto.js';
import { UploadKeyPackagesDto } from './dto/upload-key-packages.dto.js';

// My own devices (each browser with E2EE keys).
@ApiTags('devices')
@ApiCookieAuth()
@UseGuards(AccessTokenGuard)
@Controller('devices')
export class DevicesController {
  constructor(
    private readonly devices: DevicesService,
    private readonly cookies: AuthCookies,
  ) {}

  @Post()
  @UseGuards(ThrottlerGuard)
  register(@CurrentUser() me: AuthUser, @Body() dto: RegisterDeviceDto) {
    return this.devices.register(me, dto);
  }

  @Post(':id/attach')
  @HttpCode(204)
  @UseGuards(ThrottlerGuard)
  attach(
    @CurrentUser() me: AuthUser,
    @Param('id') id: string,
    @Body() dto: AttachDeviceDto,
  ) {
    return this.devices.attach(me, id, dto);
  }

  @Get()
  list(@CurrentUser() me: AuthUser) {
    return this.devices.list(me);
  }

  // Revoking the device I am using also signs this browser out.
  @Delete(':id')
  @HttpCode(204)
  async revoke(
    @CurrentUser() me: AuthUser,
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const current = (await this.devices.list(me)).find((d) => d.current);
    await this.devices.revoke(me, id);
    if (current?.id === id) this.cookies.clearSession(res);
  }

  @Post(':id/key-packages')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  uploadKeyPackages(
    @CurrentUser() me: AuthUser,
    @Param('id') id: string,
    @Body() dto: UploadKeyPackagesDto,
  ) {
    return this.devices.uploadKeyPackages(me, id, dto);
  }
}
