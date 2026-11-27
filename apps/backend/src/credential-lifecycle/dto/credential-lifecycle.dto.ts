import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';

export class IssueV3CredentialDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  studentId!: string;

  @ApiProperty({ example: 'TRAINING', description: 'CredentialTypeDefinition code or UUID' })
  @IsString()
  @MinLength(2)
  credentialTypeCode!: string;

  @ApiProperty({ example: 'Full-Stack Blockchain Engineering' })
  @IsString()
  @MinLength(3)
  courseName!: string;

  @ApiPropertyOptional({ example: 'Distinction' })
  @IsOptional()
  @IsString()
  grade?: string;

  @ApiProperty({ example: '2026-06-15' })
  @IsDateString()
  issueDate!: string;

  @ApiPropertyOptional({ example: '2028-06-15' })
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  schemaId?: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  customFields?: Record<string, unknown>;
}

export class LifecycleReasonDto {
  @ApiProperty({ example: 'Verification review requested by academic board.' })
  @IsString()
  @MinLength(5)
  reason!: string;
}

export class SupersedeCredentialDto extends IssueV3CredentialDto {
  @ApiProperty({ example: 'Corrected student surname spelling.' })
  @IsString()
  @MinLength(5)
  reason!: string;
}
