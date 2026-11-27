import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class IssuerPermissionInputDto {
  @ApiProperty()
  @IsUUID()
  credentialTypeId!: string;

  @ApiProperty({ default: true })
  @IsBoolean()
  canIssue!: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  canRevoke?: boolean;
}

export class CreateIssuerDto {
  @ApiProperty({ example: 'Dr. Priya Nair' })
  @IsString()
  @MinLength(2)
  officialName!: string;

  @ApiProperty({ example: 'priya.nair@university.edu' })
  @IsEmail()
  officialEmail!: string;

  @ApiPropertyOptional({ minLength: 8 })
  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;

  @ApiPropertyOptional({ example: 'Controller of Examinations' })
  @IsOptional()
  @IsString()
  designation?: string;

  @ApiPropertyOptional({ example: 'Academic Registry' })
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  credentialTypeIds?: string[];
}

export class UpdateIssuerDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  officialName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  designation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;
}

export class AssignIssuerPermissionsDto {
  @ApiProperty({ type: [IssuerPermissionInputDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => IssuerPermissionInputDto)
  permissions!: IssuerPermissionInputDto[];
}

export class IssuerActionReasonDto {
  @ApiProperty({ minLength: 3 })
  @IsString()
  @MinLength(3)
  reason!: string;
}

export class InviteIssuerDto {
  @ApiProperty({ example: 'registrar@university.edu' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Prof. Vikram Rao' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  designation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  credentialTypeIds?: string[];

  @ApiPropertyOptional({ default: 72 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(168)
  expiresInHours?: number;
}

export class AcceptInvitationDto {
  @ApiProperty()
  @IsString()
  @MinLength(16)
  token!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @ApiPropertyOptional({ minLength: 8 })
  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;
}

export class RequestWalletChallengeDto {
  @ApiProperty({ example: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F' })
  @IsString()
  @Matches(/^0x[a-fA-F0-9]{40}$/, { message: 'Invalid Ethereum wallet address' })
  walletAddress!: string;
}

export class VerifyWalletChallengeDto {
  @ApiProperty()
  @IsString()
  @Matches(/^0x[a-fA-F0-9]{40}$/, { message: 'Invalid Ethereum wallet address' })
  walletAddress!: string;

  @ApiProperty()
  @IsString()
  @MinLength(20)
  signature!: string;
}

