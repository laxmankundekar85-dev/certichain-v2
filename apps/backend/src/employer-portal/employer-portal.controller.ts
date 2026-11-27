import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { VerifiableCredentialsModule } from '../verifiable-credentials/verifiable-credentials.module';
import { EmployerPortalService } from './employer-portal.service';
import { LogEmployerVerifyDto, RequestConsentDto, RespondConsentDto } from './dto/employer-portal.dto';

@ApiTags('v3-employer-portal')
@ApiBearerAuth('access-token')
@Controller('v3/employer')
export class EmployerPortalController {
  constructor(private readonly service: EmployerPortalService) {}

  @Post('consent/request')
  @Roles(UserRole.EMPLOYER, UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Request candidate consent to verify a credential' })
  requestConsent(@Body() dto: RequestConsentDto, @CurrentUser() user: AuthUser) {
    return this.service.requestConsent(dto, user);
  }

  @Get('consent/student')
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'List pending and historical employer consent requests for student' })
  studentRequests(@CurrentUser() user: AuthUser) {
    return this.service.listStudentConsentRequests(user);
  }

  @Post('consent/:id/respond')
  @Roles(UserRole.STUDENT)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve or deny an employer consent request with selective disclosure' })
  respond(
    @Param('id') id: string,
    @Body() dto: RespondConsentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.respondToConsent(id, dto, user);
  }

  @Get('consent/requests')
  @Roles(UserRole.EMPLOYER, UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'List employer sent consent requests' })
  employerRequests(@CurrentUser() user: AuthUser) {
    return this.service.listEmployerRequests(user);
  }

  @Post('history')
  @Roles(UserRole.EMPLOYER, UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Record an employer verification event' })
  logVerify(@Body() dto: LogEmployerVerifyDto, @CurrentUser() user: AuthUser) {
    return this.service.logVerification(dto, user);
  }

  @Get('history')
  @Roles(UserRole.EMPLOYER, UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Get employer verification history' })
  history(@CurrentUser() user: AuthUser) {
    return this.service.getVerificationHistory(user);
  }
}

export { VerifiableCredentialsModule };

