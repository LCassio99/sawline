import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, IsJWT, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const PASSWORD_RULE = /(?=.*[A-Za-z])(?=.*\d)/;

// No role field: registering creates a new workshop and makes you its OWNER.
export class RegisterDto {
  @ApiProperty({ example: 'Brito Marcenaria' }) @IsString() @MinLength(2) @MaxLength(80) workshopName: string;
  @ApiProperty({ example: 'Luciano Brito' }) @IsString() @MinLength(2) @MaxLength(80) name: string;
  @ApiProperty({ example: 'luciano@example.com' }) @IsEmail() @MaxLength(254) email: string;

  @ApiProperty({ example: 'Str0ng!Passw0rd', description: '10–72 chars, letters and numbers' })
  @IsString() @MinLength(10) @MaxLength(72) @Matches(PASSWORD_RULE, { message: 'password must contain letters and numbers' })
  password: string;
}

export class LoginDto {
  @ApiProperty() @IsEmail() email: string;
  @ApiProperty() @IsString() @MaxLength(72) password: string;
}

export class RefreshDto {
  @ApiProperty() @IsJWT() refreshToken: string;
}

/** Owners add shop-floor operators (or other owners) to their workshop. */
export class CreateUserDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(80) name: string;
  @ApiProperty() @IsEmail() @MaxLength(254) email: string;
  @ApiProperty() @IsString() @MinLength(10) @MaxLength(72) @Matches(PASSWORD_RULE) password: string;
  @ApiProperty({ enum: ['OWNER', 'OPERATOR'] }) @IsIn(['OWNER', 'OPERATOR']) role: 'OWNER' | 'OPERATOR';
}
