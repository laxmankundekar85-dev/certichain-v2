import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { StudentsService } from './students.service';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';

@ApiTags('students')
@ApiBearerAuth('access-token')
@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Post()
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Register a student under the current institution' })
  create(@Body() dto: CreateStudentDto, @CurrentUser() user: AuthUser) {
    return this.studentsService.create(dto, user);
  }

  @Get()
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'List students in the current institution' })
  @ApiQuery({ name: 'search', required: false, type: String })
  findAll(@CurrentUser() user: AuthUser, @Query('search') search?: string) {
    return this.studentsService.findAll(user, search);
  }

  @Get(':id')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.STUDENT)
  @ApiOperation({ summary: 'Get student details' })
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.studentsService.findOne(id, user);
  }

  @Patch(':id')
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Update student details' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateStudentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.studentsService.update(id, dto, user);
  }

  @Delete(':id')
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Delete a student (only if no certificates exist)' })
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.studentsService.remove(id, user);
  }
}

