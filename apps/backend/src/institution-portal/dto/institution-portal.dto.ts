import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
  MinLength,
} from 'class-validator';

export class UpsertDepartmentDto {
  @ApiProperty() @IsString() @MinLength(2) name: string;
  @ApiProperty() @IsString() @MinLength(2) code: string;
  @ApiPropertyOptional() @IsOptional() @IsString() headName?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpsertProgramDto {
  @ApiProperty() @IsString() departmentId: string;
  @ApiProperty() @IsString() @MinLength(2) name: string;
  @ApiProperty() @IsString() @MinLength(2) code: string;
  @ApiPropertyOptional() @IsOptional() @IsString() degreeLevel?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(10) durationYears?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpsertAcademicYearDto {
  @ApiProperty() @IsString() @MinLength(4) label: string;
  @ApiProperty() @IsDateString() startDate: string;
  @ApiProperty() @IsDateString() endDate: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isCurrent?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateApprovalRequestDto {
  @ApiProperty({ example: 'BATCH' })
  @IsString()
  requestType: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetId?: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  title: string;

  @ApiProperty()
  payload: Record<string, unknown>;
}

export enum ApprovalDecision {
  APPROVE = 'APPROVE',
  REJECT = 'REJECT',
}

export class ReviewApprovalDto {
  @ApiProperty({ enum: ApprovalDecision })
  @IsEnum(ApprovalDecision)
  decision: ApprovalDecision;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateApiKeyDto {
  @ApiProperty() @IsString() @MinLength(2) name: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) scopes?: string[];
  @ApiPropertyOptional({ default: 60 }) @IsOptional() @IsInt() @Min(10) @Max(600) rateLimitPerMin?: number;
}

export class CreateWebhookDto {
  @ApiProperty() @IsUrl({ require_tld: false }) url: string;
  @ApiProperty({ type: [String] }) @IsArray() @IsString({ each: true }) events: string[];
}
