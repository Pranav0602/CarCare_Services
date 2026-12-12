import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { AuthService, JwtPayload, TokenPair, isOnboardingComplete } from './auth.service';
import { LoginDto, RefreshDto, RequestOtpDto, VerifyOtpDto } from './dtos/auth-dtos';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { RateLimitGuard } from '../common/guards/rate-limit.guard';
import { RateLimit } from '../common/decorators/rate-limit.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('request-otp')
  @RateLimit({ key: 'auth.request-otp', limit: 5, ttlSeconds: 300 })
  async requestOtp(@Body() dto: RequestOtpDto) {
    await this.authService.sendOtp(dto.phone);
    return { ok: true, message: 'Verification code sent' };
  }

  @Post('verify-otp')
  @RateLimit({ key: 'auth.verify-otp', limit: 10, ttlSeconds: 300 })
  async verifyOtp(@Body() dto: VerifyOtpDto): Promise<TokenPair> {
    return this.authService.verifyOtp(dto.phone, dto.code, dto.role);
  }

  @Post('login')
  async login(@Body() dto: LoginDto): Promise<TokenPair> {
    return this.authService.login(dto.phone, dto.password);
  }

  @Post('refresh')
  async refresh(@Body() dto: RefreshDto): Promise<TokenPair> {
    return this.authService.refreshTokens(dto.refreshToken);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@Req() req: Request & { user?: JwtPayload }) {
    const user = await this.authService.findUserById(req.user?.sub ?? '');
    if (!user) {
      throw new Error('User not found');
    }
    const { passwordHash, ...safe } = user;
    return { user: { ...safe, onboardingComplete: isOnboardingComplete(user) }, role: user.role, onboardingComplete: isOnboardingComplete(user) };
  }

  @Post('revoke')
  @UseGuards(JwtAuthGuard)
  async revoke(@Req() req: Request & { user?: JwtPayload }) {
    if (!req.user?.sub) throw new Error('Unauthorized');
    await this.authService.revokeUserTokens(req.user.sub);
    return { ok: true };
  }
}

