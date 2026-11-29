import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Matches, MaxLength } from 'class-validator';

// Proof that this browser holds the device's private key: a signature over
// "relay-device-attach:<userId>:<deviceId>:<timestamp>".
export class AttachDeviceDto {
  @ApiProperty({
    description: 'Milliseconds since 1970, at most 2 minutes old',
  })
  @IsInt()
  timestamp: number;

  @ApiProperty({ description: 'Ed25519 signature, base64url' })
  @Matches(/^[A-Za-z0-9_-]+$/)
  @MaxLength(200)
  signature: string;
}
