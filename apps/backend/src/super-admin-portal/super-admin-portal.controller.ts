import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { FraudAlertStatus, UserRole } from '@prisma/client';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { AuthUser } from '@certichain/shared-types';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { SuperAdminPortalService } from './super-admin-portal.service';

class ReviewFraudAlertDto {
  @IsEnum(FraudAlertStatus)
  status: FraudAlertStatus;

  @IsOptional()
  @IsString()
  reviewNotes?: string;
}

@ApiTags('super-admin-portal')
@ApiBearerAuth('access-token')
@Controller('v3')
export class SuperAdminPortalController {
  constructor(private readonly service: SuperAdminPortalService) {}

  @Post('fraud-alerts/scan')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Run rules-based risk detection scan (human review only)' })
  runScan(@CurrentUser() user: AuthUser) {
    return this.service.runFraudScan(user);
  }

  @Get('fraud-alerts')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'List detected risk alerts' })
  listAlerts(@Query('status') status?: FraudAlertStatus) {
    return this.service.listFraudAlerts(status);
  }

  @Post('fraud-alerts/:id/review')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Review, dismiss, or escalate a fraud alert' })
  reviewAlert(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReviewFraudAlertDto,
  ) {
    return this.service.reviewFraudAlert(user, id, dto.status, dto.reviewNotes);
  }

  @Get('system-health')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Get comprehensive system health status' })
  getSystemHealth() {
    return this.service.getSystemHealth();
  }

  @Get('blockchain/reconciliation/report')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Inspect DB vs blockchain reconciliation report (read-only)' })
  getReconciliationReport() {
    return this.service.getReconciliationReport();
  }
}
