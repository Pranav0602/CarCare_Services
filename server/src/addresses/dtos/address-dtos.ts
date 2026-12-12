import { IsBoolean, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateAddressDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(trim)
  label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  @Transform(trim)
  recipientName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(trim)
  phone?: string;

  @IsString()
  @MinLength(1, { message: 'addressLine1 must not be empty' })
  @MaxLength(255)
  @Transform(trim)
  addressLine1!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  @Transform(trim)
  addressLine2?: string;

  @IsString()
  @MinLength(1, { message: 'city must not be empty' })
  @MaxLength(100)
  @Transform(trim)
  city!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  region?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(trim)
  postalCode?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(trim)
  country?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  deliveryInstructions?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateAddressDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(trim)
  label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  @Transform(trim)
  recipientName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(trim)
  phone?: string;

  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'addressLine1 must not be empty' })
  @MaxLength(255)
  @Transform(trim)
  addressLine1?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  @Transform(trim)
  addressLine2?: string;

  @IsOptional()
  @IsString()
  @MinLength(1, { message: 'city must not be empty' })
  @MaxLength(100)
  @Transform(trim)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(trim)
  region?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(trim)
  postalCode?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(trim)
  country?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  deliveryInstructions?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
