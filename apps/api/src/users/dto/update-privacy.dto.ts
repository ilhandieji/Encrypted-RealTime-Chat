import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsOptional } from 'class-validator';
import { Audience, RequestPolicy } from '../../generated/prisma/enums.js';

export class UpdatePrivacyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  readReceipts?: boolean;

  @ApiPropertyOptional({
    enum: Audience,
    description: 'Who sees last seen and online',
  })
  @IsOptional()
  @IsEnum(Audience)
  lastSeen?: Audience;

  @ApiPropertyOptional({
    enum: RequestPolicy,
    description: 'Who may send contact requests',
  })
  @IsOptional()
  @IsEnum(RequestPolicy)
  contactRequests?: RequestPolicy;
}
