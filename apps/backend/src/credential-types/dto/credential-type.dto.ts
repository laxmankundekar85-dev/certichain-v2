import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsOptional, IsString, Matches, MinLength } from 'class-validator';

export class CreateCredentialTypeDto {
  @ApiProperty({ example: 'HONORS_DIPLOMA' })
  @IsString()
  @Matches(/^[A-Z0-9_]{2,40}$/, {
    message: 'code must be uppercase alphanumeric with underscores (2-40 chars)',
  })
  code!: string;

  @ApiProperty({ example: 'Honors Diploma' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional({ example: 'Awarded for outstanding academic honors.' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  defaultFields?: Record<string, unknown>[];
}

export class UpdateCredentialTypeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  defaultFields?: Record<string, unknown>[];
}

