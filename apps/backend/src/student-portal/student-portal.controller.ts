import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { StudentPortalService } from './student-portal.service';
import {
  CreateCorrectionRequestDto,
  CreatePortfolioShareDto,
  ReviewCorrectionRequestDto,
} from './dto/student-portal.dto';

@ApiTags('student-portal')
@Controller('v3')
export class StudentPortalController {
  constructor(private readonly service: StudentPortalService) {}

  @Get('student/portfolio')
  @ApiBearerAuth('access-token')
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'Get authenticated student academic portfolio' })
  getPortfolio(@CurrentUser() user: AuthUser) {
    return this.service.getPortfolio(user);
  }

  @Post('student/portfolio/share')
  @ApiBearerAuth('access-token')
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'Create a secure shareable link for student academic portfolio' })
  createPortfolioShare(@CurrentUser() user: AuthUser, @Body() dto: CreatePortfolioShareDto) {
    return this.service.createPortfolioShare(user, dto);
  }

  @Get('student/portfolio/shares')
  @ApiBearerAuth('access-token')
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'List student portfolio share links' })
  listPortfolioShares(@CurrentUser() user: AuthUser) {
    return this.service.listPortfolioShares(user);
  }

  @Post('student/portfolio/shares/:id/revoke')
  @ApiBearerAuth('access-token')
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'Revoke a portfolio share link' })
  revokePortfolioShare(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.revokePortfolioShare(user, id);
  }

  @Public()
  @Get('student/portfolio/public/:token')
  @ApiOperation({ summary: 'View a shared student portfolio (consent-filtered)' })
  viewPublicPortfolio(@Param('token') token: string) {
    return this.service.viewPublicPortfolio(token);
  }

  @Post('student/correction-requests')
  @ApiBearerAuth('access-token')
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'Submit a credential correction request' })
  createCorrectionRequest(@CurrentUser() user: AuthUser, @Body() dto: CreateCorrectionRequestDto) {
    return this.service.createCorrectionRequest(user, dto);
  }

  @Get('student/correction-requests')
  @ApiBearerAuth('access-token')
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'List current student correction requests' })
  listStudentCorrections(@CurrentUser() user: AuthUser) {
    return this.service.listStudentCorrectionRequests(user);
  }

  @Get('student/activity')
  @ApiBearerAuth('access-token')
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'Get unified student credential activity history' })
  getActivity(@CurrentUser() user: AuthUser) {
    return this.service.getStudentActivity(user);
  }

  @Get('institution/correction-requests')
  @ApiBearerAuth('access-token')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'List correction requests for current institution' })
  listInstitutionCorrections(@CurrentUser() user: AuthUser) {
    return this.service.listInstitutionCorrectionRequests(user);
  }

  @Post('institution/correction-requests/:id/review')
  @ApiBearerAuth('access-token')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'Approve or reject a credential correction request' })
  reviewCorrection(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReviewCorrectionRequestDto,
  ) {
    return this.service.reviewCorrectionRequest(user, id, dto);
  }
}
