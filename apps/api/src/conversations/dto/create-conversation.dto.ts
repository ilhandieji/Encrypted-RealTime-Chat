import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { MAX_GROUP_MEMBERS } from '../conversations.constants.js';

const BASE64URL = /^[A-Za-z0-9_-]+$/;

// The creator's device already built the MLS group and added everyone's devices;
// it sends one Welcome that each added device will receive.
export class CreateConversationDto {
  @ApiProperty({ enum: ['direct', 'group'] })
  @IsIn(['direct', 'group'])
  kind: 'direct' | 'group';

  @ApiProperty({ type: [String], description: 'The other users (not me)' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_GROUP_MEMBERS - 1)
  @IsString({ each: true })
  memberIds: string[];

  @ApiProperty({ description: 'MLS group id, base64url' })
  @Matches(BASE64URL)
  @MaxLength(64)
  groupId: string;

  @ApiProperty({ description: 'MLS epoch after adding the members' })
  @IsInt()
  @Min(0)
  epoch: number;

  @ApiProperty({ description: 'MLS Welcome, base64url' })
  @Matches(BASE64URL)
  @MaxLength(700_000)
  welcome: string;

  @ApiProperty({ type: [String], description: 'Devices the Welcome is for' })
  @IsArray()
  @ArrayMaxSize(MAX_GROUP_MEMBERS * 10)
  @IsString({ each: true })
  deviceIds: string[];
}
