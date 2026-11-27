import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsInt, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';

export class CreateStudentDto {
  @ApiProperty({ example: 'Alice Johnson' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiProperty({ example: 'alice@demo-college.edu' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Student@123' })
  @IsString()
  @MinLength(6)
  password!: string;

  @ApiProperty({ example: 'DEMO-2026-042' })
  @IsString()
  @MinLength(2)
  studentNumber!: string;

  @ApiPropertyOptional({ example: 'Computer Science' })
  @IsOptional()
  @IsString()
  department?: string;

  @ApiPropertyOptional({ example: 'B.Tech CSE' })
  @IsOptional()
  @IsString()
  course?: string;

  @ApiPropertyOptional({ example: 2026 })
  @IsOptional()
  @IsInt()
  @Min(1950)
  @Max(2100)
  yearOfPassing?: number;
}

