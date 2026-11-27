import { Module } from '@nestjs/common';
import { VerifiableCredentialsModule } from '../verifiable-credentials/verifiable-credentials.module';
import { EmployerPortalController } from './employer-portal.controller';
import { EmployerPortalService } from './employer-portal.service';

@Module({
  imports: [VerifiableCredentialsModule],
  controllers: [EmployerPortalController],
  providers: [EmployerPortalService],
  exports: [EmployerPortalService],
})
export class EmployerPortalModule {}

