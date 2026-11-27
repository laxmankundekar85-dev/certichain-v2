import { Module } from '@nestjs/common';
import { CertificatesModule } from '../certificates/certificates.module';
import { CredentialSchemasModule } from '../credential-schemas/credential-schemas.module';
import { IssuersModule } from '../issuers/issuers.module';
import { CredentialLifecycleController } from './credential-lifecycle.controller';
import { CredentialLifecycleService } from './credential-lifecycle.service';

@Module({
  imports: [CertificatesModule, CredentialSchemasModule, IssuersModule],
  controllers: [CredentialLifecycleController],
  providers: [CredentialLifecycleService],
  exports: [CredentialLifecycleService],
})
export class CredentialLifecycleModule {}

