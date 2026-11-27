import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class RevokeCertificateDto {
  @ApiProperty({ example: 'Administrative error in academic record.' })
  @IsString()
  @MinLength(5)
  reason!: string;
}

