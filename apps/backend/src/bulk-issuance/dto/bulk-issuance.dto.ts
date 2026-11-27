import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { BatchStatus } from '@prisma/client';

export class CreateBatchDto {
  @ApiProperty({ example: 'Fall 2026 B.Tech Graduating Class' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiProperty()
  @IsUUID()
  credentialTypeId!: string;

  @ApiProperty()
  @IsUUID()
  templateId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  schemaId?: string;
}

export class ValidateBatchDto {
  @ApiProperty({
    example: {
      studentNumber: 'student_id',
      studentName: 'student_name',
      studentEmail: 'student_email',
      courseName: 'course',
      grade: 'grade',
      issueDate: 'issue_date',
    },
  })
  @IsObject()
  columnMapping!: Record<string, string>;
}

export class UpdateBatchItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  studentNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  studentName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  studentEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  courseName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  grade?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  issueDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  customFields?: Record<string, unknown>;
}

export class ConfirmBatchDto {
  @ApiProperty({ default: true })
  @IsBoolean()
  confirmed!: boolean;
}

export class ListBatchesQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @ApiPropertyOptional({ enum: BatchStatus })
  @IsOptional()
  @IsEnum(BatchStatus)
  status?: BatchStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  to?: string;
}

