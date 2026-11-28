import { Module } from '@nestjs/common';
import { CertificatesModule } from '../certificates/certificates.module';
import { InstitutionPortalController } from './institution-portal.controller';
import { InstitutionPortalService } from './institution-portal.service';
import { ErpApiController } from './erp-api.controller';
import { ApiKeyGuard } from './guards/api-key.guard';

@Module({
  imports: [CertificatesModule],
  controllers: [InstitutionPortalController, ErpApiController],
  providers: [InstitutionPortalService, ApiKeyGuard],
  exports: [InstitutionPortalService, ApiKeyGuard],
})
export class InstitutionPortalModule {}
