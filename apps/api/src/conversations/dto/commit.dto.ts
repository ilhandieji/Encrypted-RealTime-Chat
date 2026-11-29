import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

const BASE64URL = /^[A-Za-z0-9_-]+$/;

// A change of the MLS group (devices added or removed), made at `epoch`.
export class CommitDto {
  @ApiProperty({ description: 'The epoch this commit was built on' })
  @IsInt()
  @Min(0)
  epoch: number;

  @ApiProperty({ description: 'Encrypted MLS commit, base64url' })
  @Matches(BASE64URL)
  @MaxLength(700_000)
  commit: string;

  @ApiPropertyOptional({ description: 'MLS Welcome for the added devices' })
  @IsOptional()
  @Matches(BASE64URL)
  @MaxLength(700_000)
  welcome?: string;

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  added: string[];

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  removed: string[];
}
