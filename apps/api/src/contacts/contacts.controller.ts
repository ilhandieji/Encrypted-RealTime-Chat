import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AccessTokenGuard, type AuthUser } from '../auth/access-token.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ContactsService } from './contacts.service.js';
import { ContactRequestDto } from './dto/contact-request.dto.js';

@ApiTags('contacts')
@ApiCookieAuth()
@UseGuards(AccessTokenGuard)
@Controller('contacts')
export class ContactsController {
  constructor(private readonly contacts: ContactsService) {}

  @Get()
  list(@CurrentUser() me: AuthUser) {
    return this.contacts.list(me.id);
  }

  // Rate-limited (20 per minute per IP): stops request spam and username probing.
  // ThrottlerModule is configured once (AuthModule); @Throttle overrides the limit here.
  @Post('requests')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  sendRequest(@CurrentUser() me: AuthUser, @Body() dto: ContactRequestDto) {
    return this.contacts.sendRequest(me.id, dto.username);
  }

  @Post('requests/:userId/accept')
  @HttpCode(200)
  accept(@CurrentUser() me: AuthUser, @Param('userId') userId: string) {
    return this.contacts.accept(me.id, userId);
  }

  @Post('requests/:userId/decline')
  @HttpCode(204)
  decline(@CurrentUser() me: AuthUser, @Param('userId') userId: string) {
    return this.contacts.decline(me.id, userId);
  }

  @Delete(':userId')
  @HttpCode(204)
  remove(@CurrentUser() me: AuthUser, @Param('userId') userId: string) {
    return this.contacts.remove(me.id, userId);
  }
}
