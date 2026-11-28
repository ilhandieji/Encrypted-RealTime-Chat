import {
  Controller,
  Delete,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AccessTokenGuard, type AuthUser } from '../auth/access-token.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ContactsService } from './contacts.service.js';

@ApiTags('contacts')
@ApiCookieAuth()
@UseGuards(AccessTokenGuard)
@Controller('blocks')
export class BlocksController {
  constructor(private readonly contacts: ContactsService) {}

  @Post(':userId')
  @HttpCode(200)
  block(@CurrentUser() me: AuthUser, @Param('userId') userId: string) {
    return this.contacts.block(me.id, userId);
  }

  @Delete(':userId')
  @HttpCode(204)
  unblock(@CurrentUser() me: AuthUser, @Param('userId') userId: string) {
    return this.contacts.unblock(me.id, userId);
  }
}
