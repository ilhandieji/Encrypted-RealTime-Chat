import {
  Body,
  Controller,
  Get,
  HttpCode,
  Logger,
  Param,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AccessTokenGuard, type AuthUser } from './access-token.guard.js';
import { AuthCookies } from './auth-cookies.js';
import { OAUTH_COOKIE, REFRESH_COOKIE } from './auth.constants.js';
import { AuthService, type SignedInUser } from './auth.service.js';
import { CurrentUser } from './current-user.decorator.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { OAuthService } from './oauth/oauth.service.js';
import { type SessionMeta, SessionService } from './session.service.js';
import { TokenService } from './token.service.js';
import {
  RealtimeService,
  sessionRoom,
  userRoom,
} from '../realtime/realtime.service.js';

const meta = (req: Request): SessionMeta => ({
  userAgent: req.headers['user-agent']?.slice(0, 300),
});

const cookie = (req: Request, name: string) =>
  req.cookies?.[name] as string | undefined;

// `@Res({ passthrough: true })` gives us the Express response to set cookies, while
// Nest still turns our return value into the JSON body.
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
    private readonly cookies: AuthCookies,
    private readonly oauth: OAuthService,
    private readonly config: ConfigService,
    private readonly realtime: RealtimeService,
  ) {}

  // Creates a session for this device and writes the cookies.
  private async signIn(req: Request, res: Response, user: SignedInUser) {
    const session = await this.sessions.create(user.id, meta(req));
    const access = await this.tokens.signAccess({
      sub: user.id,
      sid: session.sessionId,
    });
    this.cookies.setSession(res, { access, refresh: session.refreshToken });
    return user;
  }

  // ThrottlerGuard limits how often one IP may call these (password guessing).
  @Post('register')
  @UseGuards(ThrottlerGuard)
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.signIn(req, res, await this.auth.register(dto));
  }

  @Post('login')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.signIn(req, res, await this.auth.login(dto));
  }

  // The web app calls this when an API call answers 401 (access token expired).
  @Post('refresh')
  @HttpCode(204)
  @UseGuards(ThrottlerGuard)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = cookie(req, REFRESH_COOKIE);
    try {
      if (!token) throw new UnauthorizedException();
      const session = await this.sessions.rotate(token, meta(req));
      const access = await this.tokens.signAccess({
        sub: session.userId,
        sid: session.sessionId,
      });
      this.cookies.setSession(res, { access, refresh: session.refreshToken });
    } catch (error) {
      this.cookies.clearSession(res);
      throw error;
    }
  }

  // Works even with an expired access token: it only needs the refresh cookie.
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = cookie(req, REFRESH_COOKIE);
    const sessionId = token ? await this.sessions.revokeByToken(token) : null;
    // Open sockets of this browser close too.
    if (sessionId) this.realtime.disconnect(sessionRoom(sessionId));
    this.cookies.clearSession(res);
  }

  @Post('logout-all')
  @HttpCode(204)
  @ApiCookieAuth()
  @UseGuards(AccessTokenGuard)
  async logoutAll(
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.sessions.revokeAll(user.id);
    this.realtime.disconnect(userRoom(user.id));
    this.cookies.clearSession(res);
  }

  @Get('me')
  @ApiCookieAuth()
  @UseGuards(AccessTokenGuard)
  me(@CurrentUser() user: AuthUser) {
    return this.auth.findById(user.id);
  }

  // When the web app proxies HTTP through its own domain (Vercel without a custom
  // domain), the browser opens the WebSocket straight to the API host, where it has no
  // cookies. This hands it a 60-second token that can only open that socket.
  // Declared before ':provider' so "socket-token" is not read as an OAuth provider.
  @Get('socket-token')
  @ApiCookieAuth()
  @UseGuards(AccessTokenGuard)
  async socketToken(@CurrentUser() user: AuthUser) {
    const token = await this.tokens.signSocket({
      sub: user.id,
      sid: user.sessionId,
    });
    return { token };
  }

  // Which "Continue with ..." buttons the login page should show.
  @Get('providers')
  providers() {
    return this.oauth.enabled();
  }

  // Step 1 of OAuth: the browser navigates here, we redirect it to Google/GitHub.
  @Get(':provider')
  startOAuth(
    @Param('provider') provider: string,
    @Query('returnTo') returnTo: string | undefined,
    @Res() res: Response,
  ) {
    const { url, cookie: pending } = this.oauth.start(provider, returnTo);
    this.cookies.setOAuth(res, pending);
    res.redirect(url);
  }

  // Step 2: Google/GitHub send the browser back here with ?code=...&state=...
  @Get(':provider/callback')
  async finishOAuth(
    @Param('provider') provider: string,
    @Query() query: Record<string, string>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const webUrl = this.config.getOrThrow<string>('WEB_URL');
    this.cookies.clearOAuth(res);
    try {
      const { profile, returnTo } = await this.oauth.finish(
        provider,
        query,
        cookie(req, OAUTH_COOKIE),
      );
      const user = await this.auth.oauth({ provider, ...profile });
      await this.signIn(req, res, user);
      res.redirect(`${webUrl}${returnTo}`);
    } catch (error) {
      // Never log tokens; the message is enough to debug.
      this.logger.warn(`OAuth ${provider} failed: ${String(error)}`);
      const code =
        error instanceof ConflictException ? 'EmailInUse' : 'OAuthFailed';
      res.redirect(`${webUrl}/login?error=${code}`);
    }
  }
}
