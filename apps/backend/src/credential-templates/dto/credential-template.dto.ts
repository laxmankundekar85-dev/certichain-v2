import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TemplateLayout } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MinLength,
} from 'class-validator';

export class CreateTemplateDto {
  @ApiProperty({ example: 'Official Engineering Degree Template' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  credentialTypeId!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  schemaId?: string;

  @ApiPropertyOptional({ enum: TemplateLayout, default: TemplateLayout.LANDSCAPE })
  @IsOptional()
  @IsEnum(TemplateLayout)
  layout?: TemplateLayout;

  @ApiPropertyOptional({ example: '#312e81' })
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  primaryColor?: string;

  @ApiPropertyOptional({ example: '#4f46e5' })
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  accentColor?: string;

  @ApiPropertyOptional({ example: 'Issued under the authority of the Academic Council.' })
  @IsOptional()
  @IsString()
  footerText?: string;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  dynamicFields?: unknown[];
}

export class UpdateTemplateDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  schemaId?: string;

  @ApiPropertyOptional({ enum: TemplateLayout })
  @IsOptional()
  @IsEnum(TemplateLayout)
  layout?: TemplateLayout;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  primaryColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  accentColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  footerText?: string;

  @ApiPropertyOptional({ type: 'array' })
  @IsOptional()
  @IsArray()
  dynamicFields?: unknown[];
}

