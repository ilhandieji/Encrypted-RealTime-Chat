import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AvatarColor } from '../../generated/prisma/enums.js';
import {
  ABOUT_MAX,
  DISPLAY_NAME_MAX,
  USERNAME_PATTERN,
} from '../users.constants.js';

// PATCH body: every field is optional, only the sent ones change.
export class UpdateProfileDto {
  @ApiPropertyOptional({ maxLength: DISPLAY_NAME_MAX })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(DISPLAY_NAME_MAX)
  displayName?: string;

  @ApiPropertyOptional({ pattern: USERNAME_PATTERN.source })
  @IsOptional()
  @Matches(USERNAME_PATTERN, {
    message: 'Username must be 3-20 characters: a-z, 0-9, _ and .',
  })
  username?: string;

  @ApiPropertyOptional({ maxLength: ABOUT_MAX })
  @IsOptional()
  @IsString()
  @MaxLength(ABOUT_MAX)
  about?: string;

  @ApiPropertyOptional({ enum: AvatarColor })
  @IsOptional()
  @IsEnum(AvatarColor)
  avatarColor?: AvatarColor;
}
