import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole, WorkflowApprovalStatus } from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { InstitutionPortalService } from './institution-portal.service';
import {
  CreateApiKeyDto,
  CreateApprovalRequestDto,
  CreateWebhookDto,
  ReviewApprovalDto,
  UpsertAcademicYearDto,
  UpsertDepartmentDto,
  UpsertProgramDto,
} from './dto/institution-portal.dto';

@ApiTags('institution-portal')
@ApiBearerAuth('access-token')
@Controller('v3/institution')
export class InstitutionPortalController {
  constructor(private readonly service: InstitutionPortalService) {}

  // ── Departments, Programs, Academic Years ─────────────────────────
  @Get('departments')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'List institution departments' })
  listDepartments(@CurrentUser() user: AuthUser) {
    return this.service.listDepartments(user);
  }

  @Post('departments')
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Create department' })
  createDepartment(@CurrentUser() user: AuthUser, @Body() dto: UpsertDepartmentDto) {
    return this.service.createDepartment(user, dto);
  }

  @Patch('departments/:id')
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Update or deactivate department' })
  updateDepartment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: Partial<UpsertDepartmentDto>,
  ) {
    return this.service.updateDepartment(user, id, dto);
  }

  @Delete('departments/:id')
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Delete department if unreferenced' })
  deleteDepartment(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.deleteDepartment(user, id);
  }

  @Get('programs')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  listPrograms(@CurrentUser() user: AuthUser) {
    return this.service.listPrograms(user);
  }

  @Post('programs')
  @Roles(UserRole.INSTITUTION_ADMIN)
  createProgram(@CurrentUser() user: AuthUser, @Body() dto: UpsertProgramDto) {
    return this.service.createProgram(user, dto);
  }

  @Patch('programs/:id')
  @Roles(UserRole.INSTITUTION_ADMIN)
  updateProgram(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: Partial<UpsertProgramDto>,
  ) {
    return this.service.updateProgram(user, id, dto);
  }

  @Get('academic-years')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  listAcademicYears(@CurrentUser() user: AuthUser) {
    return this.service.listAcademicYears(user);
  }

  @Post('academic-years')
  @Roles(UserRole.INSTITUTION_ADMIN)
  createAcademicYear(@CurrentUser() user: AuthUser, @Body() dto: UpsertAcademicYearDto) {
    return this.service.createAcademicYear(user, dto);
  }

  @Patch('academic-years/:id')
  @Roles(UserRole.INSTITUTION_ADMIN)
  updateAcademicYear(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: Partial<UpsertAcademicYearDto>,
  ) {
    return this.service.updateAcademicYear(user, id, dto);
  }

  // ── Multi-Level Certificate Approval Workflow ─────────────────────
  @Get('approvals')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  listApprovals(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: WorkflowApprovalStatus,
  ) {
    return this.service.listApprovals(user, status);
  }

  @Post('approvals')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  createApproval(@CurrentUser() user: AuthUser, @Body() dto: CreateApprovalRequestDto) {
    return this.service.createApprovalRequest(user, dto);
  }

  @Post('approvals/:id/coordinator-review')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  coordinatorReview(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReviewApprovalDto,
  ) {
    return this.service.coordinatorReview(user, id, dto);
  }

  @Post('approvals/:id/admin-review')
  @Roles(UserRole.INSTITUTION_ADMIN)
  adminReview(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReviewApprovalDto,
  ) {
    return this.service.adminReview(user, id, dto);
  }

  // ── ERP & API Integration ─────────────────────────────────────────
  @Get('integrations/api-keys')
  @Roles(UserRole.INSTITUTION_ADMIN)
  listApiKeys(@CurrentUser() user: AuthUser) {
    return this.service.listApiKeys(user);
  }

  @Post('integrations/api-keys')
  @Roles(UserRole.INSTITUTION_ADMIN)
  createApiKey(@CurrentUser() user: AuthUser, @Body() dto: CreateApiKeyDto) {
    return this.service.createApiKey(user, dto);
  }

  @Delete('integrations/api-keys/:id')
  @Roles(UserRole.INSTITUTION_ADMIN)
  revokeApiKey(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.revokeApiKey(user, id);
  }

  @Get('integrations/webhooks')
  @Roles(UserRole.INSTITUTION_ADMIN)
  listWebhooks(@CurrentUser() user: AuthUser) {
    return this.service.listWebhooks(user);
  }

  @Post('integrations/webhooks')
  @Roles(UserRole.INSTITUTION_ADMIN)
  createWebhook(@CurrentUser() user: AuthUser, @Body() dto: CreateWebhookDto) {
    return this.service.createWebhook(user, dto);
  }

  @Post('integrations/webhooks/:id/test')
  @Roles(UserRole.INSTITUTION_ADMIN)
  testWebhook(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.testWebhook(user, id);
  }

  @Get('integrations/webhooks/:id/deliveries')
  @Roles(UserRole.INSTITUTION_ADMIN)
  listWebhookDeliveries(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.listWebhookDeliveries(user, id);
  }
}
