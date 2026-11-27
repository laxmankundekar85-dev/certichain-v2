import { Module } from '@nestjs/common';
import { CertificatesModule } from '../certificates/certificates.module';
import { IssuersModule } from '../issuers/issuers.module';
import { BatchValidationService } from './batch-validation.service';
import { BatchWorkerService } from './batch-worker.service';
import { BatchReportService } from './batch-report.service';
import { BatchIssuanceService } from './batch-issuance.service';
import { BulkIssuanceController } from './bulk-issuance.controller';

@Module({
  imports: [CertificatesModule, IssuersModule],
  controllers: [BulkIssuanceController],
  providers: [
    BatchValidationService,
    BatchWorkerService,
    BatchReportService,
    BatchIssuanceService,
  ],
  exports: [BatchIssuanceService],
})
export class BulkIssuanceModule {}

