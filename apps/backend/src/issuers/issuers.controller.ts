import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { Roles } from '../common/decorators/roles.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { IssuersService } from './issuers.service';
import {
  AcceptInvitationDto,
  AssignIssuerPermissionsDto,
  CreateIssuerDto,
  InviteIssuerDto,
  IssuerActionReasonDto,
  RequestWalletChallengeDto,
  UpdateIssuerDto,
  VerifyWalletChallengeDto,
} from './dto/issuer.dto';

@ApiTags('v3-issuers')
@ApiBearerAuth('access-token')
@Controller('v3/issuers')
export class IssuersController {
  constructor(private readonly service: IssuersService) {}

  @Get()
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'List authorized issuers scoped by role and institution' })
  list(@CurrentUser() user: AuthUser) {
    return this.service.listIssuers(user);
  }

  @Get('me')
  @Roles(UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'Get current authenticated issuer profile and permissions' })
  me(@CurrentUser() user: AuthUser) {
    return this.service.getMyProfile(user);
  }

  @Post()
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Directly create an authorized issuer account' })
  create(@Body() dto: CreateIssuerDto, @CurrentUser() user: AuthUser) {
    return this.service.createIssuer(dto, user);
  }

  @Get('invitations/list')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'List issuer invitations' })
  listInvitations(@CurrentUser() user: AuthUser) {
    return this.service.listInvitations(user);
  }

  @Post('invitations')
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Invite an issuer via secure hashed token email' })
  invite(@Body() dto: InviteIssuerDto, @CurrentUser() user: AuthUser) {
    return this.service.createInvitation(dto, user);
  }

  @Post('invitations/accept')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept a single-use issuer invitation token' })
  acceptInvitation(@Body() dto: AcceptInvitationDto) {
    return this.service.acceptInvitation(dto);
  }

  @Post('invitations/:invitationId/resend')
  @Roles(UserRole.INSTITUTION_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend an active/expired issuer invitation with a fresh token' })
  resendInvitation(@Param('invitationId') invitationId: string, @CurrentUser() user: AuthUser) {
    return this.service.resendInvitation(invitationId, user);
  }

  @Post('invitations/:invitationId/revoke')
  @Roles(UserRole.INSTITUTION_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke a pending issuer invitation' })
  revokeInvitation(@Param('invitationId') invitationId: string, @CurrentUser() user: AuthUser) {
    return this.service.revokeInvitation(invitationId, user);
  }

  @Get(':id')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'Get issuer details, permissions, and wallet history' })
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.getIssuer(id, user);
  }

  @Patch(':id')
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Update issuer metadata' })
  update(@Param('id') id: string, @Body() dto: UpdateIssuerDto, @CurrentUser() user: AuthUser) {
    return this.service.updateIssuer(id, dto, user);
  }

  @Patch(':id/permissions')
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Assign credential type permissions to an issuer' })
  assignPermissions(
    @Param('id') id: string,
    @Body() dto: AssignIssuerPermissionsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.assignPermissions(id, dto, user);
  }

  @Post(':id/activate')
  @Roles(UserRole.INSTITUTION_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Activate a pending issuer' })
  activate(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.activateIssuer(id, user);
  }

  @Post(':id/suspend')
  @Roles(UserRole.INSTITUTION_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend an authorized issuer' })
  suspend(
    @Param('id') id: string,
    @Body() dto: IssuerActionReasonDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.suspendIssuer(id, dto.reason, user);
  }

  @Post(':id/reactivate')
  @Roles(UserRole.INSTITUTION_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reactivate a suspended issuer' })
  reactivate(
    @Param('id') id: string,
    @Body() dto: IssuerActionReasonDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.reactivateIssuer(id, dto.reason, user);
  }

  @Post(':id/revoke')
  @Roles(UserRole.INSTITUTION_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Permanently revoke issuer authorization' })
  revoke(
    @Param('id') id: string,
    @Body() dto: IssuerActionReasonDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.revokeIssuer(id, dto.reason, user);
  }

  @Get(':id/history')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @ApiOperation({ summary: 'Get issuer activity, issued credentials, and wallet history' })
  history(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.getIssuerHistory(id, user);
  }

  @Post(':id/wallet/challenge')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request a signed-message challenge to link/change an issuer wallet' })
  requestWalletChallenge(
    @Param('id') id: string,
    @Body() dto: RequestWalletChallengeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.requestWalletChallenge(id, dto.walletAddress, user);
  }

  @Post(':id/wallet/verify')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify wallet ownership via Ethers.js v6 signature verification' })
  verifyWallet(
    @Param('id') id: string,
    @Body() dto: VerifyWalletChallengeDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.verifyWalletOwnership(id, dto.walletAddress, dto.signature, user);
  }

  @Post(':id/wallet/revoke')
  @Roles(UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke a compromised or outdated issuer wallet' })
  revokeWallet(
    @Param('id') id: string,
    @Body() dto: IssuerActionReasonDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.revokeWallet(id, dto.reason, user);
  }
}

