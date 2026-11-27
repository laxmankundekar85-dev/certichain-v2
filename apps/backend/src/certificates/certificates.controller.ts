import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CertificateStatus, UserRole } from '@prisma/client';
import { Response } from 'express';
import { AuthUser } from '@certichain/shared-types';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CertificatesService } from './certificates.service';
import { IssueCertificateDto } from './dto/issue-certificate.dto';
import { RevokeCertificateDto } from './dto/revoke-certificate.dto';

@ApiTags('certificates')
@ApiBearerAuth('access-token')
@Controller('certificates')
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Issue a new academic certificate (generates PDF + submits to blockchain)' })
  issue(@Body() dto: IssueCertificateDto, @CurrentUser() user: AuthUser) {
    return this.certificatesService.issue(dto, user);
  }

  @Get()
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.STUDENT)
  @ApiOperation({ summary: 'List certificates scoped to the authenticated role' })
  @ApiQuery({ name: 'status', required: false, enum: CertificateStatus })
  findAll(@CurrentUser() user: AuthUser, @Query('status') status?: CertificateStatus) {
    return this.certificatesService.findAll(user, status);
  }

  @Get(':id')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.STUDENT)
  @ApiOperation({ summary: 'Get certificate metadata and blockchain transaction details' })
  findOne(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.certificatesService.findOne(id, user);
  }

  @Get(':id/download')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.STUDENT)
  @ApiOperation({ summary: 'Download exact issued certificate PDF' })
  async download(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const { buffer, certificateId } = await this.certificatesService.getPdfFile(id, user);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${certificateId}.pdf"`,
      'Content-Length': buffer.length,
    });
    res.send(buffer);
  }

  @Get(':id/qr')
  @Roles(UserRole.SUPER_ADMIN, UserRole.INSTITUTION_ADMIN, UserRole.STUDENT)
  @ApiOperation({ summary: 'Get certificate verification QR code PNG' })
  async getQr(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const buffer = await this.certificatesService.getQrFile(id, user);
    res.set({
      'Content-Type': 'image/png',
      'Content-Length': buffer.length,
    });
    res.send(buffer);
  }

  @Post(':id/revoke')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.INSTITUTION_ADMIN)
  @ApiOperation({ summary: 'Revoke an active certificate on-chain and in PostgreSQL' })
  revoke(
    @Param('id') id: string,
    @Body() dto: RevokeCertificateDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.certificatesService.revoke(id, dto.reason, user);
  }
}

