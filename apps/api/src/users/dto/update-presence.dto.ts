import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { PresencePreference } from '../../generated/prisma/enums.js';

export class UpdatePresenceDto {
  @ApiProperty({ enum: PresencePreference })
  @IsEnum(PresencePreference)
  preference: PresencePreference;
}
