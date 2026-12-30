import { Body, Controller, Get, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthService, JwtPayload, TokenPair } from './auth.service';
import { AdminLoginDto, ChangePasswordDto, GarageVerifyOtpDto, LoginDto, RefreshDto, RequestOtpDto, SetPasswordDto, VerifyOtpDto } from './dtos/auth-dtos';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { RateLimit } from '../common/decorators/rate-limit.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private identifierOf(dto: LoginDto): string {
    return (dto.identifier ?? dto.email ?? dto.phone ?? '').trim();
  }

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

  /** Dedicated garage-partner OTP registration/login (never creates ADMIN). */
  @Post('garage/register-or-login')
  @RateLimit({ key: 'auth.garage-otp', limit: 10, ttlSeconds: 300 })
  async garageRegisterOrLogin(@Body() dto: GarageVerifyOtpDto): Promise<TokenPair> {
    return this.authService.verifyGarageOtp(dto.phone, dto.code);
  }

  @Post('garage/request-otp')
  @RateLimit({ key: 'auth.garage-request-otp', limit: 5, ttlSeconds: 300 })
  async garageRequestOtp(@Body() dto: RequestOtpDto) {
    await this.authService.sendOtp(dto.phone);
    return { ok: true, message: 'Verification code sent' };
  }

  @Post('login')
  @RateLimit({ key: 'auth.login', limit: 10, ttlSeconds: 300 })
  async login(@Body() dto: LoginDto): Promise<TokenPair> {
    const identifier = this.identifierOf(dto);
    if (!identifier) throw new UnauthorizedException('Invalid credentials');
    return this.authService.login(identifier, dto.password);
  }

  @Post('admin/login')
  @RateLimit({ key: 'auth.admin-login', limit: 5, ttlSeconds: 300 })
  async adminLogin(@Body() dto: AdminLoginDto): Promise<TokenPair> {
    return this.authService.adminLogin(dto.identifier, dto.password);
  }

  @Post('set-password')
  @UseGuards(JwtAuthGuard)
  async setPassword(@Req() req: Request & { user?: JwtPayload }, @Body() dto: SetPasswordDto) {
    if (!req.user?.sub) throw new UnauthorizedException('Unauthorized');
    await this.authService.setPassword(req.user.sub, dto.password);
    return { ok: true };
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  async changePassword(@Req() req: Request & { user?: JwtPayload }, @Body() dto: ChangePasswordDto): Promise<TokenPair> {
    if (!req.user?.sub) throw new UnauthorizedException('Unauthorized');
    return this.authService.changePassword(req.user.sub, dto.currentPassword, dto.newPassword);
  }

  @Post('refresh')
  async refresh(@Body() dto: RefreshDto): Promise<TokenPair> {
    return this.authService.refreshTokens(dto.refreshToken);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@Req() req: Request & { user?: JwtPayload }) {
    if (!req.user?.sub) throw new UnauthorizedException('Unauthorized');
    return this.authService.getMe(req.user.sub);
  }

  @Post('revoke')
  @UseGuards(JwtAuthGuard)
  async revoke(@Req() req: Request & { user?: JwtPayload }) {
    if (!req.user?.sub) throw new UnauthorizedException('Unauthorized');
    await this.authService.revokeUserTokens(req.user.sub);
    return { ok: true };
  }
}
