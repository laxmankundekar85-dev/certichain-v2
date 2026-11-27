import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AnalyticsService } from './analytics.service';

@ApiTags('analytics')
@ApiBearerAuth('access-token')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('super-admin')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Get platform-wide analytics (Super Admin)' })
  getSuperAdmin() {
    return this.analyticsService.getSuperAdminAnalytics();
  }

  @Get('institution')
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Get analytics for the current institution' })
  getInstitution(@CurrentUser() user: AuthUser) {
    return this.analyticsService.getInstitutionAnalytics(user.institutionId);
  }

  @Get('v3-intelligence')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Get V3 credential lifecycle, verification, and batch intelligence' })
  getV3Intelligence(@CurrentUser() user: AuthUser) {
    return this.analyticsService.getV3Intelligence(
      user.role === UserRole.SUPER_ADMIN ? undefined : user.institutionId,
    );
  }
}

