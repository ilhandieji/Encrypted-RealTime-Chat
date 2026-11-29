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
import { ConversationsService } from './conversations.service.js';
import { CommitDto } from './dto/commit.dto.js';
import { CreateConversationDto } from './dto/create-conversation.dto.js';
import { SendMessageDto } from './dto/send-message.dto.js';

@ApiTags('conversations')
@ApiCookieAuth()
@UseGuards(AccessTokenGuard)
@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Post()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  create(@CurrentUser() me: AuthUser, @Body() dto: CreateConversationDto) {
    return this.conversations.create(me, dto);
  }

  @Get()
  list(@CurrentUser() me: AuthUser) {
    return this.conversations.list(me.id);
  }

  @Get(':id/devices')
  devices(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.conversations.devices(me, id);
  }

  @Post(':id/commits')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  commit(
    @CurrentUser() me: AuthUser,
    @Param('id') id: string,
    @Body() dto: CommitDto,
  ) {
    return this.conversations.commit(me, id, dto);
  }

  // 120 messages per minute per IP: generous for people, a brake for spam.
  @Post(':id/messages')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  send(
    @CurrentUser() me: AuthUser,
    @Param('id') id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.conversations.send(me, id, dto.payload);
  }

  @Delete(':id/members/me')
  @HttpCode(204)
  leave(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.conversations.leave(me, id);
  }
}
