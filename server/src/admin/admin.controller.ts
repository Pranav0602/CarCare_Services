import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AdminService, AdminActor } from './admin.service';
import { AdminPatchGarageDto, CancelRequestAdminDto, CatalogDto, CreateUserDto, OverrideStatusDto, ReassignRequestDto, ReviewVisibilityDto, UpdatePayoutDto, UpdateSettingsDto, UpdateUserRoleDto, UpdateUserStatusDto, VerifyGarageDto } from './dtos/admin-dtos';

type AuthedReq = Request & { user?: { sub?: string; role?: string } };

function boolParam(v?: string): boolean | undefined {
  if (v === undefined) return undefined;
  return v === 'true';
}
function numParam(v?: string): number | undefined {
  if (v === undefined || v === '') return undefined;
  const n = Number(v);
  return Number.isNaN(n) ? undefined : n;
}

@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  private actor(req: AuthedReq): AdminActor {
    const id = req.user?.sub;
    if (!id) throw new UnauthorizedException('Unauthorized');
    const forwarded = req.headers['x-forwarded-for'];
    const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() || req.ip || undefined;
    return { userId: id, role: req.user?.role, ip };
  }

  @Get('dashboard')
  async dashboard() {
    return this.admin.getDashboard();
  }

  // garages
  @Get('garages')
  async listGarages(@Query() q: Record<string, string>) {
    return this.admin.listGarages({ verificationStatus: q.verificationStatus, isAcceptingOrders: boolParam(q.isAcceptingOrders), city: q.city, search: q.search, limit: numParam(q.limit), offset: numParam(q.offset) });
  }

  @Get('garages/:id')
  async getGarage(@Param('id') id: string) {
    return this.admin.getGarage(id);
  }

  @Post('garages/:id/verify')
  async verifyGarage(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: VerifyGarageDto) {
    return this.admin.verifyGarage(id, dto, this.actor(req));
  }

  @Patch('garages/:id')
  async patchGarage(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: AdminPatchGarageDto) {
    return this.admin.patchGarage(id, dto, this.actor(req));
  }

  // users
  @Get('users')
  async listUsers(@Query() q: Record<string, string>) {
    return this.admin.listUsers({ role: q.role, accountStatus: q.accountStatus, search: q.search, limit: numParam(q.limit), offset: numParam(q.offset) });
  }

  @Get('users/:id')
  async getUser(@Param('id') id: string) {
    return this.admin.getUser(id);
  }

  @Post('users')
  async createUser(@Req() req: AuthedReq, @Body() dto: CreateUserDto) {
    return this.admin.createUser(dto, this.actor(req));
  }

  @Patch('users/:id/status')
  async updateUserStatus(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: UpdateUserStatusDto) {
    return this.admin.updateUserStatus(id, dto, this.actor(req));
  }

  @Patch('users/:id/role')
  async updateUserRole(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: UpdateUserRoleDto) {
    return this.admin.updateUserRole(id, dto.role, this.actor(req));
  }

  @Post('users/:id/revoke-sessions')
  async revokeSessions(@Req() req: AuthedReq, @Param('id') id: string) {
    return this.admin.revokeSessions(id, this.actor(req));
  }

  // service requests
  @Get('service-requests')
  async listRequests(@Query() q: Record<string, string>) {
    return this.admin.listRequests({ status: q.status, garageId: q.garageId, customerId: q.customerId, dateFrom: q.dateFrom, dateTo: q.dateTo, staleOnly: boolParam(q.staleOnly), search: q.search, limit: numParam(q.limit), offset: numParam(q.offset) });
  }

  @Get('service-requests/:id')
  async getRequest(@Param('id') id: string) {
    return this.admin.getRequest(id);
  }

  @Post('service-requests/:id/cancel')
  async cancelRequest(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: CancelRequestAdminDto) {
    return this.admin.cancelRequest(id, dto.reason, this.actor(req));
  }

  @Post('service-requests/:id/reassign')
  async reassignRequest(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: ReassignRequestDto) {
    return this.admin.reassignRequest(id, dto, this.actor(req));
  }

  @Post('service-requests/:id/override-status')
  async overrideStatus(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: OverrideStatusDto) {
    return this.admin.overrideStatus(id, dto, this.actor(req));
  }

  @Patch('service-requests/:id/payout')
  async updatePayout(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: UpdatePayoutDto) {
    return this.admin.updatePayout(id, dto.payoutStatus, this.actor(req));
  }

  // catalog
  @Post('services-catalog')
  async createCatalog(@Req() req: AuthedReq, @Body() dto: CatalogDto) {
    return this.admin.createCatalog({ name: dto.name ?? '', category: dto.category, description: dto.description, iconUrl: dto.iconUrl }, this.actor(req));
  }

  @Patch('services-catalog/:id')
  async updateCatalog(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: CatalogDto) {
    return this.admin.updateCatalog(id, dto, this.actor(req));
  }

  @Delete('services-catalog/:id')
  async deleteCatalog(@Req() req: AuthedReq, @Param('id') id: string) {
    return this.admin.deleteCatalog(id, this.actor(req));
  }

  // reviews
  @Get('reviews')
  async listReviews(@Query() q: Record<string, string>) {
    return this.admin.listReviews({ garageId: q.garageId, rating: numParam(q.rating), isHidden: boolParam(q.isHidden), search: q.search, limit: numParam(q.limit), offset: numParam(q.offset) });
  }

  @Patch('reviews/:id/visibility')
  async setReviewVisibility(@Req() req: AuthedReq, @Param('id') id: string, @Body() dto: ReviewVisibilityDto) {
    return this.admin.setReviewVisibility(id, dto.isHidden, this.actor(req));
  }

  @Delete('reviews/:id')
  async deleteReview(@Req() req: AuthedReq, @Param('id') id: string) {
    return this.admin.deleteReview(id, this.actor(req));
  }

  // audit + settings
  @Get('audit-logs')
  async listAuditLogs(@Query() q: Record<string, string>) {
    return this.admin.listAuditLogs({ actorId: q.actorId, action: q.action, entityType: q.entityType, entityId: q.entityId, dateFrom: q.dateFrom, dateTo: q.dateTo, limit: numParam(q.limit), offset: numParam(q.offset) });
  }

  @Get('settings')
  async getSettings() {
    return this.admin.getSettings();
  }

  @Patch('settings')
  async updateSettings(@Req() req: AuthedReq, @Body() dto: UpdateSettingsDto) {
    return this.admin.updateSettings(dto, this.actor(req));
  }
}
