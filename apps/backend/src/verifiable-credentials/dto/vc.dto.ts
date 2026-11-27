import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayNotEmpty,
  IsArray,
  IsEmail,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class VerifyW3cVcDto {
  @ApiProperty({ type: 'object', additionalProperties: true })
  @IsObject()
  credential!: Record<string, unknown>;
}

export class CreateSdPresentationDto {
  @ApiProperty()
  @IsString()
  certificateId!: string;

  @ApiProperty({
    example: ['studentName', 'courseName', 'institutionName'],
    type: [String],
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  disclosedFields!: string[];

  @ApiPropertyOptional({ default: 168 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(720)
  expiresInHours?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  recipientEmail?: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  holderPublicKeyJwk?: Record<string, unknown>;
}

export class VerifySdJwtDto {
  @ApiProperty()
  @IsString()
  presentation!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  expectedNonce?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  expectedAudience?: string;
}

