import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { DISPLAY_NAME_MAX } from '../../users/users.constants.js';

// A DTO describes the request body. The decorators are the validation rules
// (checked by the global ValidationPipe) and @ApiProperty feeds Swagger.
export class RegisterDto {
  @ApiProperty({ example: 'sara@example.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @ApiProperty({ example: 'Sara Kim', maxLength: DISPLAY_NAME_MAX })
  @IsString()
  @MinLength(1)
  @MaxLength(DISPLAY_NAME_MAX)
  displayName: string;
}
