import { IsArray, IsIn, IsISO8601, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { Transform } from 'class-transformer';

export type ServiceTypeValue = 'PACKAGE' | 'CUSTOM_DIAGNOSTIC';

export const CUSTOM_DIAGNOSTIC_MIN_DESCRIPTION = 10;

export class CreateServiceRequestDto {
  @IsUUID('4', { message: 'vehicleId must be a UUID' })
  vehicleId!: string;

  @IsUUID('4', { message: 'garageId must be a UUID' })
  garageId!: string;

  @IsOptional()
  @IsIn(['PACKAGE', 'CUSTOM_DIAGNOSTIC'], { message: 'serviceType must be PACKAGE or CUSTOM_DIAGNOSTIC' })
  serviceType?: ServiceTypeValue;

  /** Required when serviceType is PACKAGE. */
  @ValidateIf((dto: CreateServiceRequestDto) => (dto.serviceType ?? 'PACKAGE') === 'PACKAGE')
  @IsString()
  @MinLength(1, { message: 'servicePackage is required for PACKAGE requests' })
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  servicePackage?: string;

  /**
   * For CUSTOM_DIAGNOSTIC, a useful issue description (notes). Required and
   * must contain at least CUSTOM_DIAGNOSTIC_MIN_DESCRIPTION characters.
   */
  @ValidateIf((dto: CreateServiceRequestDto) => dto.serviceType === 'CUSTOM_DIAGNOSTIC')
  @IsString()
  @MinLength(CUSTOM_DIAGNOSTIC_MIN_DESCRIPTION, {
    message: `notes must describe the issue (at least ${CUSTOM_DIAGNOSTIC_MIN_DESCRIPTION} characters) for CUSTOM_DIAGNOSTIC requests`,
  })
  @MaxLength(4000)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  notes?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  issueImages?: string[];

  /** ISO 8601 timestamp with timezone. Must be a valid date. */
  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'scheduleDate must be a valid ISO 8601 timestamp' })
  scheduleDate?: string;

  /** Saved address for MOBILE_SERVICE fulfillment. */
  @IsOptional()
  @IsUUID('4', { message: 'addressId must be a UUID' })
  addressId?: string;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => (value === undefined || value === null ? value : String(value)))
  totalAmount?: string;
}
