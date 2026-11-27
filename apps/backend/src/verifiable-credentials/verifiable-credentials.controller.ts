import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { AuthUser } from '@certichain/shared-types';
import { Roles } from '../common/decorators/roles.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { VerifiableCredentialsService } from './verifiable-credentials.service';
import { CreateSdPresentationDto, VerifySdJwtDto, VerifyW3cVcDto } from './dto/vc.dto';

@ApiTags('v3-verifiable-credentials')
@ApiBearerAuth('access-token')
@Controller('v3/vc')
export class VerifiableCredentialsController {
  constructor(private readonly service: VerifiableCredentialsService) {}

  @Get('did-document')
  @Public()
  @ApiOperation({ summary: 'Get platform DID document and Ed25519 public verification method' })
  didDocument() {
    return this.service.getDidDocument();
  }

  @Get(':certificateId')
  @Roles(UserRole.STUDENT, UserRole.INSTITUTION_ADMIN, UserRole.AUTHORIZED_ISSUER, UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Export a standards-based W3C Verifiable Credential with Ed25519 proof' })
  issueVc(@Param('certificateId') certificateId: string, @CurrentUser() user: AuthUser) {
    return this.service.issueW3cCredential(certificateId, user);
  }

  @Post('verify')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify a W3C Verifiable Credential signature and live registry status' })
  verifyVc(@Body() dto: VerifyW3cVcDto) {
    return this.service.verifyW3cCredential(dto.credential);
  }

  @Post('sd-jwt/share')
  @Roles(UserRole.STUDENT, UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Create a privacy-preserving SD-JWT selective disclosure share link' })
  createShare(@Body() dto: CreateSdPresentationDto, @CurrentUser() user: AuthUser) {
    return this.service.createSelectiveDisclosureShare(dto, user);
  }

  @Post('sd-jwt/verify')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify an IETF SD-JWT selective disclosure presentation' })
  verifySdJwt(@Body() dto: VerifySdJwtDto) {
    return this.service.verifySdJwtPresentation(dto.presentation, {
      expectedNonce: dto.expectedNonce,
      expectedAudience: dto.expectedAudience,
    });
  }

  @Get('shares/my')
  @Roles(UserRole.STUDENT)
  @ApiOperation({ summary: 'List student active and revoked selective-disclosure share links' })
  listMyShares(@CurrentUser() user: AuthUser) {
    return this.service.listMyShares(user);
  }

  @Post('shares/:id/revoke')
  @Roles(UserRole.STUDENT, UserRole.SUPER_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke a previously created credential share link' })
  revokeShare(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.revokeShareToken(id, user);
  }

  @Get('share/:token')
  @Public()
  @ApiOperation({ summary: 'Resolve and cryptographically verify a student consent share link' })
  resolveShare(@Param('token') token: string) {
    return this.service.resolveShareToken(token);
  }
}

