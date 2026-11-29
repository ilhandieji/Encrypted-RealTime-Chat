import { ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsOptional, IsString } from 'class-validator';

export class ClaimDto {
  @ApiPropertyOptional({
    type: [String],
    description: 'Only these devices (default: all)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  deviceIds?: string[];
}
