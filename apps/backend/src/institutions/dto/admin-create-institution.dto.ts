import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsEmail,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export class AdminCreateInstitutionDto {
  @ApiProperty() @IsString() @MinLength(2) name: string;
  @ApiProperty() @IsString() @MinLength(2) registrationNo: string;
  @ApiProperty() @IsEmail() officialEmail: string;
  @ApiPropertyOptional() @IsOptional() @IsString() institutionCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() institutionType?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() country?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() state?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() city?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() website?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() address?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() logoUrl?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) verificationDocs?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() walletAddress?: string;
  @ApiProperty() @IsString() @MinLength(2) primaryAdminName: string;
  @ApiProperty() @IsEmail() primaryAdminEmail: string;
}

export class AcceptInstitutionInvitationDto {
  @ApiProperty() @IsString() token: string;
  @ApiProperty() @IsString() @MinLength(8) password: string;
}
