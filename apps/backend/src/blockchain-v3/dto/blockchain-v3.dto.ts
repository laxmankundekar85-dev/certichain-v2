import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsOptional, IsString, IsUUID, Matches, MinLength } from 'class-validator';

export class AuthorizeIssuerV3Dto {
  @ApiProperty()
  @IsUUID()
  institutionId!: string;

  @ApiProperty({ example: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F' })
  @IsString()
  @Matches(/^0x[a-fA-F0-9]{40}$/)
  walletAddress!: string;
}

export class LifecycleReasonV3Dto {
  @ApiProperty({ minLength: 3 })
  @IsString()
  @MinLength(3)
  reason!: string;
}

export class AnchorBatchV3Dto {
  @ApiProperty()
  @IsUUID()
  batchId!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  registerOnChain?: boolean = true;
}

export class VerifyMerkleProofDto {
  @ApiProperty()
  @IsString()
  batchId!: string;

  @ApiProperty()
  @IsString()
  institutionId!: string;

  @ApiProperty()
  @IsString()
  credentialId!: string;

  @ApiProperty()
  @IsString()
  credentialHash!: string;

  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  proof!: string[];
}

