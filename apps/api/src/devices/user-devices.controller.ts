import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AccessTokenGuard, type AuthUser } from '../auth/access-token.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { DevicesService } from './devices.service.js';
import { ClaimDto } from './dto/claim.dto.js';

// Other people's public device keys. Friends only (and yourself).
@ApiTags('devices')
@ApiCookieAuth()
@UseGuards(AccessTokenGuard)
@Controller('users/:userId')
export class UserDevicesController {
  constructor(private readonly devices: DevicesService) {}

  @Get('devices')
  devicesOf(@CurrentUser() me: AuthUser, @Param('userId') userId: string) {
    return this.devices.devicesOf(me.id, userId);
  }

  // Rate-limited so nobody can drain someone's one-time keys.
  @Post('key-packages/claim')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  claim(
    @CurrentUser() me: AuthUser,
    @Param('userId') userId: string,
    @Body() dto: ClaimDto,
  ) {
    return this.devices.claim(me.id, userId, dto.deviceIds);
  }
}
