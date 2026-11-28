import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '@certichain/shared-types';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CertificatesService } from '../certificates/certificates.service';
import { IssueCertificateDto } from '../certificates/dto/issue-certificate.dto';
import { ApiKeyGuard, ApiKeyScopes } from './guards/api-key.guard';

@ApiTags('erp-integration')
@ApiHeader({ name: 'x-api-key', required: true, description: 'Institution API Key' })
@Public()
@UseGuards(ApiKeyGuard)
@Controller('v3/erp')
export class ErpApiController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @Get('certificates')
  @ApiKeyScopes('certificates:read')
  @ApiOperation({ summary: 'List institution certificates via ERP API key' })
  listCertificates(@CurrentUser() erpUser: AuthUser) {
    return this.certificatesService.findAll(erpUser);
  }

  @Get('certificates/:id')
  @ApiKeyScopes('certificates:read')
  @ApiOperation({ summary: 'Get institution certificate details via ERP API key' })
  getCertificate(@Param('id') id: string, @CurrentUser() erpUser: AuthUser) {
    return this.certificatesService.findOne(id, erpUser);
  }

  @Post('certificates')
  @ApiKeyScopes('certificates:issue')
  @ApiOperation({ summary: 'Issue a certificate via ERP API key (institution-scoped)' })
  issueCertificate(@Body() dto: IssueCertificateDto, @CurrentUser() erpUser: AuthUser) {
    return this.certificatesService.issue(dto, erpUser);
  }
}
