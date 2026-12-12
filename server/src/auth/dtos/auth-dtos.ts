import { IsIn, IsOptional, IsString, Length, Matches } from 'class-validator';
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

  @IsOptional()
  @IsIn(['CUSTOMER', 'GARAGE_OWNER', 'ADMIN'])
  role?: 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN';

  @IsOptional()
  @IsString()
  @Length(1, 255)
  fullName?: string;
}

export class LoginDto {
  @Transform(normalize)
  @IsString()
  @IsSupportedPhone({ message: 'phone must be a supported number in +91XXXXXXXXXX format' })
  phone!: string;

  @IsOptional()
  @IsString()
  @Length(4, 128)
  password?: string;
}

export class RefreshDto {
  @IsString()
  @Length(10, 500)
  refreshToken!: string;
}
