import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { IsInt, IsOptional, IsString, validateSync } from 'class-validator';

// The environment variables our app needs. The decorators are the rules.
class Env {
  @IsString()
  DATABASE_URL: string;

  @IsInt()
  PORT: number = 4000; // default used when PORT is not set

  @IsString()
  CORS_ORIGINS: string = 'http://localhost:3000'; // comma-separated list

  @IsOptional() // not used yet, reserved for Redis later
  @IsString()
  REDIS_URL?: string;
}

// ConfigModule calls this once at startup. If something is wrong we throw, so the
// app refuses to start instead of failing later in the middle of a request.
export function validateEnv(config: Record<string, unknown>) {
  const env = plainToInstance(Env, config, { enableImplicitConversion: true });
  const errors = validateSync(env);
  if (errors.length) {
    throw new Error(
      `Invalid .env: ${errors.map((e) => e.property).join(', ')}`,
    );
  }
  return env;
}
