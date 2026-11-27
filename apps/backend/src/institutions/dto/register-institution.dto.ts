import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, Matches, MinLength } from 'class-validator';

export class RegisterInstitutionDto {
  @ApiProperty({ example: 'National Institute of Technology' })
  @IsString()
  @MinLength(3)
  name!: string;

  @ApiProperty({ example: 'NIT-REG-2026-01' })
  @IsString()
  @MinLength(3)
  registrationNo!: string;

  @ApiProperty({ example: 'registrar@nit.edu' })
  @IsEmail()
  officialEmail!: string;

  @ApiProperty({ example: 'Dr. Ramesh Kumar' })
  @IsString()
  @MinLength(2)
  adminName!: string;

  @ApiProperty({ example: 'admin@nit.edu' })
  @IsEmail()
  adminEmail!: string;

  @ApiProperty({ example: 'StrongPass@123' })
  @IsString()
  @MinLength(8)
  adminPassword!: string;

  @ApiPropertyOptional({ example: 'NH-66, Surathkal' })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional({ example: '+91-9876543210' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'https://nit.edu' })
  @IsOptional()
  @IsString()
  website?: string;

  @ApiPropertyOptional({ example: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8' })
  @IsOptional()
  @IsString()
  @Matches(/^0x[a-fA-F0-9]{40}$/, { message: 'walletAddress must be a valid Ethereum address' })
  walletAddress?: string;
}

