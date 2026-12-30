import { IsArray, IsBoolean, IsIn, IsNumber, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Owner-facing create DTO. Verification/commission/rating fields are intentionally absent (server-controlled). */
export class CreateGarageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Transform(trim)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  address?: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  operatingHours?: Record<string, unknown>;

  @IsOptional()
  @IsIn(['GARAGE_DROPOFF', 'MOBILE_SERVICE'])
  fulfillmentType?: 'GARAGE_DROPOFF' | 'MOBILE_SERVICE';

  @IsOptional()
  @IsNumber()
  serviceRadiusKm?: number;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  coverImageUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  galleryUrls?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  verificationDocs?: string[];

  @IsOptional()
  @IsString()
  businessLicenseUrl?: string;

  @IsOptional()
  @IsBoolean()
  isAcceptingOrders?: boolean;
}

export class UpdateGarageDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Transform(trim)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  address?: string;

  @IsOptional()
  @IsNumber()
  latitude?: number;

  @IsOptional()
  @IsNumber()
  longitude?: number;

  @IsOptional()
  operatingHours?: Record<string, unknown>;

  @IsOptional()
  @IsIn(['GARAGE_DROPOFF', 'MOBILE_SERVICE'])
  fulfillmentType?: 'GARAGE_DROPOFF' | 'MOBILE_SERVICE';

  @IsOptional()
  @IsNumber()
  serviceRadiusKm?: number;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsString()
  coverImageUrl?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  galleryUrls?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  verificationDocs?: string[];

  @IsOptional()
  @IsString()
  businessLicenseUrl?: string;

  @IsOptional()
  @IsBoolean()
  isAcceptingOrders?: boolean;
}

export class SubmitVerificationDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  verificationDocs?: string[];

  @IsOptional()
  @IsString()
  businessLicenseUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
