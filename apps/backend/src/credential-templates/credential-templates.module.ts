import { Module } from '@nestjs/common';
import { CertificatesModule } from '../certificates/certificates.module';
import { CredentialTemplatesController } from './credential-templates.controller';
import { CredentialTemplatesService } from './credential-templates.service';

@Module({
  imports: [CertificatesModule],
  controllers: [CredentialTemplatesController],
  providers: [CredentialTemplatesService],
  exports: [CredentialTemplatesService],
})
export class CredentialTemplatesModule {}

