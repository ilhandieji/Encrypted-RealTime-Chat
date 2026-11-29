import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  MAX_KEY_PACKAGE_BYTES,
  MAX_KEY_PACKAGES_PER_UPLOAD,
} from '../devices.constants.js';

// base64url makes 3 bytes into 4 characters.
const MAX_TEXT = Math.ceil((MAX_KEY_PACKAGE_BYTES * 4) / 3);

export class UploadKeyPackagesDto {
  @ApiProperty({
    type: [String],
    description: 'Encoded MLS KeyPackages, base64url',
  })
  @IsArray()
  @ArrayMaxSize(MAX_KEY_PACKAGES_PER_UPLOAD)
  @IsString({ each: true })
  @MaxLength(MAX_TEXT, { each: true })
  keyPackages: string[];

  @ApiPropertyOptional({
    description: 'Replaces the reusable last-resort KeyPackage',
  })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_TEXT)
  lastResort?: string;
}
