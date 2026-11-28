import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ApprovalStatus, UserRole } from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { InstitutionsService } from './institutions.service';
import { RegisterInstitutionDto } from './dto/register-institution.dto';
import { UpdateInstitutionDto } from './dto/update-institution.dto';
import { RejectInstitutionDto } from './dto/reject-institution.dto';
import {
  AcceptInstitutionInvitationDto,
  AdminCreateInstitutionDto,
} from './dto/admin-create-institution.dto';

@ApiTags('institutions')
@Controller('institutions')
export class InstitutionsController {
  constructor(private readonly institutionsService: InstitutionsService) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Submit a new institution registration request' })
  register(@Body() dto: RegisterInstitutionDto) {
    return this.institutionsService.register(dto);
  }

  @Post('admin-create')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Super Admin adds a new institution in PENDING status' })
  adminCreate(@Body() dto: AdminCreateInstitutionDto, @CurrentUser() user: AuthUser) {
    return this.institutionsService.adminCreate(dto, user);
  }

  @Public()
  @Post('invitations/accept')
  @ApiOperation({ summary: 'Primary institution admin accepts invitation and sets password' })
  acceptInvitation(@Body() dto: AcceptInstitutionInvitationDto) {
    return this.institutionsService.acceptInvitation(dto);
  }

  @Get(':id/details')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Get detailed institution profile, on-chain V3 status, and history' })
  getDetails(@Param('id') id: string) {
    return this.institutionsService.getDetails(id);
  }

  @Get()
  @Roles(UserRole.SUPER_ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'List all institutions (Super Admin)' })
  @ApiQuery({ name: 'status', required: false, enum: ApprovalStatus })
  findAll(@Query('status') status?: ApprovalStatus) {
    return this.institutionsService.findAll(status);
  }

  @Get(':id')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Get institution details' })
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.institutionsService.findOne(id, user);
  }

  @Patch(':id')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Update institution profile' })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateInstitutionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.institutionsService.update(id, dto, user);
  }

  @Patch(':id/approve')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Approve institution and authorize on-chain' })
  approve(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.institutionsService.approve(id, user);
  }

  @Patch(':id/reject')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Reject institution registration with reason' })
  reject(
    @Param('id') id: string,
    @Body() dto: RejectInstitutionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.institutionsService.reject(id, dto.reason, user);
  }

  @Patch(':id/suspend')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Suspend an active institution' })
  suspend(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.institutionsService.suspend(id, user);
  }

  @Patch(':id/reactivate')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Reactivate a suspended institution' })
  reactivate(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.institutionsService.reactivate(id, user);
  }
}

