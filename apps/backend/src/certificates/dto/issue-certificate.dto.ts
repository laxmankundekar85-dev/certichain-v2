import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CertificateType } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';

export class IssueCertificateDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  studentId!: string;

  @ApiProperty({ enum: CertificateType, default: CertificateType.DEGREE })
  @IsEnum(CertificateType)
  certificateType!: CertificateType;

  @ApiProperty({ example: 'Bachelor of Computer Science' })
  @IsString()
  @MinLength(3)
  courseName!: string;

  @ApiPropertyOptional({ example: 'First Class with Distinction' })
  @IsOptional()
  @IsString()
  grade?: string;

  @ApiProperty({ example: '2026-06-15' })
  @IsDateString()
  issueDate!: string;
}

