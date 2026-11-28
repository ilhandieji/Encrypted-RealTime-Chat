import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class ContactRequestDto {
  @ApiProperty({ example: 'sara.kim' })
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  username: string;
}
