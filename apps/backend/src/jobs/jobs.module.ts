import { Global, Module } from '@nestjs/common';
import { CertificateIssuanceJobService } from './certificate-issuance.service';
import { ReconciliationService } from './reconciliation.service';

@Global()
@Module({
  providers: [CertificateIssuanceJobService, ReconciliationService],
  exports: [CertificateIssuanceJobService, ReconciliationService],
})
export class JobsModule {}

