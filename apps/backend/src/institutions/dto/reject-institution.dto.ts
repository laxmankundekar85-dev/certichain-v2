import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class RejectInstitutionDto {
  @ApiProperty({ example: 'Invalid registration documentation provided.' })
  @IsString()
  @MinLength(5)
  reason!: string;
}

