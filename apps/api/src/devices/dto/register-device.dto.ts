import { ApiProperty } from '@nestjs/swagger';
import {
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDeviceDto {
  @ApiProperty({ example: 'Firefox on Linux', maxLength: 60 })
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name: string;

  @ApiProperty({ description: 'Ed25519 public key (32 bytes), base64url' })
  @Matches(/^[A-Za-z0-9_-]+$/)
  @Length(43, 43) // 32 bytes in base64url without padding
  signaturePublicKey: string;
}
