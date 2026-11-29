import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AccessTokenGuard, type AuthUser } from '../auth/access-token.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { AckDto } from './dto/ack.dto.js';
import { EnvelopesService } from './envelopes.service.js';

// This browser's mailbox of encrypted envelopes.
@ApiTags('conversations')
@ApiCookieAuth()
@UseGuards(AccessTokenGuard)
@Controller('envelopes')
export class EnvelopesController {
  constructor(private readonly envelopes: EnvelopesService) {}

  @Get()
  fetch(@CurrentUser() me: AuthUser) {
    return this.envelopes.fetch(me.sessionId);
  }

  @Post('ack')
  @HttpCode(200)
  ack(@CurrentUser() me: AuthUser, @Body() dto: AckDto) {
    return this.envelopes.ack(me.sessionId, dto.ids);
  }
}
