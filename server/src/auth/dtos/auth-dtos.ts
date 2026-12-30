import { IsIn, IsOptional, IsString, Length, Matches, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { normalizePhone } from '../../common/utils/phone';
import { IsSupportedPhone } from '../../common/validators/is-supported-phone';

const normalize = ({ value }: { value: unknown }) => (typeof value === 'string' ? normalizePhone(value) : value);

export class RequestOtpDto {
  @Transform(normalize)
  @IsString()
  @IsSupportedPhone({ message: 'phone must be a supported number in +91XXXXXXXXXX format' })
  phone!: string;
}

export class VerifyOtpDto {
  @Transform(normalize)
  @IsString()
  @IsSupportedPhone({ message: 'phone must be a supported number in +91XXXXXXXXXX format' })
  phone!: string;

  @IsString()
  @Matches(/^\d{6}$/, { message: 'code must be the 6-digit verification code' })
  code!: string;

  /** Public OTP only ever creates CUSTOMER; ADMIN/GARAGE_OWNER are rejected server-side. */
  @IsOptional()
  @IsIn(['CUSTOMER'])
  role?: 'CUSTOMER';

  @IsOptional()
  @IsString()
  @Length(1, 255)
  fullName?: string;
}

export class GarageVerifyOtpDto {
  @Transform(normalize)
  @IsString()
  @IsSupportedPhone({ message: 'phone must be a supported number in +91XXXXXXXXXX format' })
  phone!: string;

  @IsString()
  @Matches(/^\d{6}$/)
  code!: string;

  @IsOptional()
  @IsString()
  @Length(1, 255)
  fullName?: string;
}

export class LoginDto {
  /** Phone (+91…) or email identifier. */
  @Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    return value.includes('@') ? value.trim().toLowerCase() : normalizePhone(value);
  })
  @IsString()
  identifier?: string;

  @Transform(normalize)
  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  @Length(4, 128)
  password?: string;
}

export class AdminLoginDto {
  @IsString()
  @Length(3, 255)
  identifier!: string;

  @IsString()
  @Length(4, 128)
  password!: string;
}

export class SetPasswordDto {
  @IsString()
  @MinLength(8, { message: 'password must be at least 8 characters' })
  @Length(8, 128)
  password!: string;
}

export class ChangePasswordDto {
  @IsString()
  @Length(1, 128)
  currentPassword!: string;

  @IsString()
  @MinLength(8, { message: 'newPassword must be at least 8 characters' })
  @Length(8, 128)
  newPassword!: string;
}

export class RefreshDto {
  @IsString()
  @Length(10, 500)
  refreshToken!: string;
}
