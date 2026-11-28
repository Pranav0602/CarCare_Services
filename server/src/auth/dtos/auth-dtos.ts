import { IsIn, IsOptional, IsString, Length } from 'class-validator';

export class RequestOtpDto {
  @IsString()
  @Length(10, 15)
  phone!: string;
}

export class VerifyOtpDto {
  @IsString()
  @Length(10, 15)
  phone!: string;

  @IsString()
  @Length(4, 10)
  code!: string;

  @IsOptional()
  @IsIn(['CUSTOMER', 'GARAGE_OWNER', 'ADMIN'])
  role?: 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN';

  @IsOptional()
  @Length(1, 255)
  fullName?: string;
}

export class LoginDto {
  @IsString()
  @Length(10, 15)
  phone!: string;

  @IsOptional()
  @Length(4, 128)
  password?: string;
}

export class RefreshDto {
  @IsString()
  @Length(10, 500)
  refreshToken!: string;
}
