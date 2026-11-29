import { ApiProperty } from '@nestjs/swagger';
import { Matches, MaxLength } from 'class-validator';

export class SendMessageDto {
  @ApiProperty({
    description: 'Encrypted MLS application message, base64url (max 64 KB)',
  })
  @Matches(/^[A-Za-z0-9_-]+$/)
  @MaxLength(90_000)
  payload: string;
}
