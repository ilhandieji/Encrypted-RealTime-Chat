import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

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

  @ApiProperty({ example: 'Sara Kim' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;
}
