import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CredentialLifecycleService } from './credential-lifecycle.service';
import {
  IssueV3CredentialDto,
  LifecycleReasonDto,
  SupersedeCredentialDto,
} from './dto/credential-lifecycle.dto';

@ApiTags('v3-credentials')
@ApiBearerAuth('access-token')
@Controller('v3/credentials')
export class CredentialLifecycleController {
  constructor(private readonly service: CredentialLifecycleService) {}

  @Post('issue')
  @HttpCode(HttpStatus.ACCEPTED)
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'Issue a V3 credential using configurable type, template, and schema' })
  issue(@Body() dto: IssueV3CredentialDto, @CurrentUser() user: AuthUser) {
    return this.service.issueV3(dto, user);
  }

  @Get(':id/lifecycle')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER, UserRole.STUDENT)
  @ApiOperation({ summary: 'Get credential lifecycle state and replacement relationships' })
  getLifecycle(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.getLifecycle(id, user);
  }

  @Get(':id/history')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER, UserRole.STUDENT)
  @ApiOperation({ summary: 'Get append-only lifecycle status history' })
  getHistory(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.getHistory(id, user);
  }

  @Post(':id/suspend')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Temporarily suspend a credential with a reason' })
  suspend(
    @Param('id') id: string,
    @Body() dto: LifecycleReasonDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.suspend(id, dto.reason, user);
  }

  @Post(':id/reinstate')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Reinstate a suspended credential' })
  reinstate(
    @Param('id') id: string,
    @Body() dto: LifecycleReasonDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.reinstate(id, dto.reason, user);
  }

  @Post(':id/supersede')
  @HttpCode(HttpStatus.ACCEPTED)
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Issue a replacement credential and mark the old one SUPERSEDED' })
  supersede(
    @Param('id') id: string,
    @Body() dto: SupersedeCredentialDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.supersede(id, dto, user);
  }
}

