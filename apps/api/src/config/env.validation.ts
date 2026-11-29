import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import {
  IsInt,
  Min,
  IsOptional,
  IsString,
  MinLength,
  validateSync,
} from 'class-validator';

// The environment variables our app needs. The decorators are the rules.
class Env {
  @IsString()
  DATABASE_URL: string;

  @IsInt()
  PORT: number = 4000; // default used when PORT is not set

  @IsString()
  CORS_ORIGINS: string = 'http://localhost:3000'; // comma-separated list

  // Signs the access-token JWTs. Long and random: openssl rand -hex 32
  @IsString()
  @MinLength(32)
  JWT_ACCESS_SECRET: string;

  @IsString()
  WEB_URL: string = 'http://localhost:3000'; // where OAuth sends the user back

  @IsString()
  API_PUBLIC_URL: string = 'http://localhost:4000'; // used to build OAuth callback URLs

  // Reverse proxies in front of the API in production (Railway edge = 1, + Vercel = 2).
  @IsOptional()
  @IsInt()
  @Min(1)
  TRUST_PROXY_HOPS?: number;

  @IsOptional() // e.g. ".relay.com" in production so web and api share the cookies
  @IsString()
  COOKIE_DOMAIN?: string;

  @IsOptional()
  @IsString()
  NODE_ENV?: string;

  // OAuth apps. A provider is enabled only when both of its values are set.
  @IsOptional()
  @IsString()
  GOOGLE_CLIENT_ID?: string;

  @IsOptional()
  @IsString()
  GOOGLE_CLIENT_SECRET?: string;

  @IsOptional()
  @IsString()
  GITHUB_CLIENT_ID?: string;

  @IsOptional()
  @IsString()
  GITHUB_CLIENT_SECRET?: string;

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
