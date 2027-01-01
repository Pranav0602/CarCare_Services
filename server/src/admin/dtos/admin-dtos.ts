import { IsBoolean, IsEmail, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Type, Transform } from 'class-transformer';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class VerifyGarageDto {
  @IsIn(['APPROVE', 'REJECT', 'SUSPEND'])
  action!: 'APPROVE' | 'REJECT' | 'SUSPEND';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @Transform(trim)
  reason?: string;
}

export class AdminPatchGarageDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  commissionRate?: number;

  @IsOptional()
  @IsIn(['GARAGE_DROPOFF', 'MOBILE_SERVICE'])
  fulfillmentType?: 'GARAGE_DROPOFF' | 'MOBILE_SERVICE';

  @IsOptional()
  @IsBoolean()
  isAcceptingOrders?: boolean;

  @IsOptional()
  @IsString()
  ownerId?: string;
}

export class CreateUserDto {
  @IsIn(['GARAGE_OWNER', 'ADMIN'])
  role!: 'GARAGE_OWNER' | 'ADMIN';

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password?: string;
}

export class UpdateUserStatusDto {
  @IsIn(['ACTIVE', 'SUSPENDED', 'DEACTIVATED'])
  status!: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  @Transform(trim)
  reason?: string;
}

export class UpdateUserRoleDto {
  @IsIn(['CUSTOMER', 'GARAGE_OWNER', 'ADMIN'])
  role!: 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN';
}

export class CancelRequestAdminDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  @Transform(trim)
  reason!: string;
}

export class ReassignRequestDto {
  @IsUUID('4', { message: 'garageId must be a UUID' })
  garageId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class OverrideStatusDto {
  @IsIn(['PENDING', 'QUOTED', 'ACCEPTED', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED'])
  status!: 'PENDING' | 'QUOTED' | 'ACCEPTED' | 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED';

  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  @Transform(trim)
  reason!: string;
}

export class UpdatePayoutDto {
  @IsIn(['UNSETTLED', 'PENDING', 'PAID', 'HELD'])
  payoutStatus!: 'UNSETTLED' | 'PENDING' | 'PAID' | 'HELD';
}

export class CatalogDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(trim)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  category?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  iconUrl?: string;
}

export class ReviewVisibilityDto {
  @IsBoolean()
  isHidden!: boolean;
}

export class UpdateSettingsDto {
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  defaultCommissionRate?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10080)
  requestExpiryMinutes?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  maintenanceBanner?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  supportPhone?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  supportEmail?: string;
}
