import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Transform, Type } from 'class-transformer';

const MIN_YEAR = 1950;
/** Latest plausible model year: current year + 1 (new model years). */
export const maxVehicleYear = () => new Date().getFullYear() + 1;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateVehicleDto {
  @IsString()
  @MinLength(1, { message: 'make is required' })
  @MaxLength(100)
  @Transform(trim)
  make!: string;

  @IsString()
  @MinLength(1, { message: 'model is required' })
  @MaxLength(100)
  @Transform(trim)
  model!: string;

  @Type(() => Number)
  @IsInt({ message: 'year must be an integer' })
  @Min(MIN_YEAR, { message: `year must be >= ${MIN_YEAR}` })
  @Max(maxVehicleYear(), { message: `year must be <= ${maxVehicleYear()}` })
  year!: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(trim)
  licensePlate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(trim)
  fuelType?: string;

  @IsOptional()
  @IsString()
  @MinLength(11, { message: 'vin must be 11-17 characters' })
  @MaxLength(17, { message: 'vin must be 11-17 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  vin?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'mileage must be an integer' })
  @Min(0, { message: 'mileage must be >= 0' })
  @Max(5_000_000, { message: 'mileage must be <= 5000000' })
  mileage?: number;
}

export class UpdateVehicleDto {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'make must not be empty' })
  @MaxLength(100)
  @Transform(trim)
  make?: string;

  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'model must not be empty' })
  @MaxLength(100)
  @Transform(trim)
  model?: string;

  @IsOptional()
  @IsInt({ message: 'year must be an integer' })
  @Min(MIN_YEAR, { message: `year must be >= ${MIN_YEAR}` })
  @Max(maxVehicleYear(), { message: `year must be <= ${maxVehicleYear()}` })
  year?: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(trim)
  licensePlate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(trim)
  fuelType?: string;

  @IsOptional()
  @IsString()
  @MinLength(11, { message: 'vin must be 11-17 characters' })
  @MaxLength(17, { message: 'vin must be 11-17 characters' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  vin?: string;

  @IsOptional()
  @IsInt({ message: 'mileage must be an integer' })
  @Min(0, { message: 'mileage must be >= 0' })
  @Max(5_000_000, { message: 'mileage must be <= 5000000' })
  mileage?: number;
}

export const VEHICLE_MIN_YEAR = MIN_YEAR;
