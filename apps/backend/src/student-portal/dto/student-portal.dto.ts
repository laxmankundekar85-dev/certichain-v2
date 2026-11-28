import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';

export class CreatePortfolioShareDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  includeProfile?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  includeSkills?: boolean;

  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  certificateIds: string[];

  @ApiPropertyOptional({ default: 168 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2160)
  expiresInHours?: number;
}

export class CreateCorrectionRequestDto {
  @ApiProperty()
  @IsString()
  certificateId: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  fieldName: string;

  @ApiProperty()
  @IsString()
  currentValue: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  requestedValue: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  reason: string;
}

export enum CorrectionDecision {
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export class ReviewCorrectionRequestDto {
  @ApiProperty({ enum: CorrectionDecision })
  @IsEnum(CorrectionDecision)
  decision: CorrectionDecision;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reviewerNotes?: string;
}
