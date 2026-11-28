import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiPropertyOptional({ example: 'superadmin@certichain.dev', description: 'Email address or Student ID' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  email?: string;

  @ApiPropertyOptional({ example: 'DEMO-2024-001', description: 'Unique Student ID' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  studentId?: string;

  @ApiProperty({ example: 'SuperAdmin@123' })
  @IsString()
  @MinLength(6)
  password!: string;
}

