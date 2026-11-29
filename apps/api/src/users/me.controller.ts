import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AccessTokenGuard, type AuthUser } from '../auth/access-token.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { UpdatePresenceDto } from './dto/update-presence.dto.js';
import { UpdatePrivacyDto } from './dto/update-privacy.dto.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';
import { UsersService } from './users.service.js';

// Routes about the signed-in user. @UseGuards on the class protects all of them.
@ApiTags('me')
@ApiCookieAuth()
@UseGuards(AccessTokenGuard)
@Controller('me')
export class MeController {
  constructor(private readonly users: UsersService) {}

  @Get()
  me(@CurrentUser() user: AuthUser) {
    return this.users.getMe(user.id);
  }

  @Patch()
  updateProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.users.updateProfile(user.id, dto);
  }

  @Patch('presence')
  setPresence(@CurrentUser() user: AuthUser, @Body() dto: UpdatePresenceDto) {
    return this.users.setPresence(user.id, dto.preference);
  }

  @Get('privacy')
  privacy(@CurrentUser() user: AuthUser) {
    return this.users.getPrivacy(user.id);
  }

  @Patch('privacy')
  updatePrivacy(@CurrentUser() user: AuthUser, @Body() dto: UpdatePrivacyDto) {
    return this.users.updatePrivacy(user.id, dto);
  }

  // Rate-limited: an export reads a lot of rows.
  @Get('export')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  exportData(@CurrentUser() user: AuthUser) {
    return this.users.exportData(user.id, user.sessionId);
  }

  @Get('bootstrap')
  bootstrap(@CurrentUser() user: AuthUser) {
    return this.users.bootstrap(user.id);
  }
}
