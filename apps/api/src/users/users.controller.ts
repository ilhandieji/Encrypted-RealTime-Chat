import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AccessTokenGuard, type AuthUser } from '../auth/access-token.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { UsersService } from './users.service.js';

// Looking up other people. Signed-in users only, and never returns an email.
@ApiTags('users')
@ApiCookieAuth()
@UseGuards(AccessTokenGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get(':username')
  findByUsername(
    @CurrentUser() me: AuthUser,
    @Param('username') username: string,
  ) {
    return this.users.findByUsername(me.id, username);
  }
}
