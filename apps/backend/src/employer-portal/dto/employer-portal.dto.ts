import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsIn, IsOptional, IsString } from 'class-validator';

export class RequestConsentDto {
  @ApiProperty()
  @IsString()
  certificateId!: string;

  @ApiProperty({ example: ['studentName', 'courseName', 'institutionName'], type: [String] })
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  requestedFields!: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  employerOrg?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class RespondConsentDto {
  @ApiProperty({ enum: ['APPROVED', 'DENIED'] })
  @IsIn(['APPROVED', 'DENIED'])
  decision!: 'APPROVED' | 'DENIED';

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  disclosedFields?: string[];
}

export class LogEmployerVerifyDto {
  @ApiProperty()
  @IsString()
  certificateId!: string;

  @ApiProperty({ enum: ['STANDARD', 'W3C_VC', 'SD_JWT', 'MERKLE'] })
  @IsIn(['STANDARD', 'W3C_VC', 'SD_JWT', 'MERKLE'])
  verificationMode!: string;

  @ApiProperty()
  @IsString()
  result!: string;
}

