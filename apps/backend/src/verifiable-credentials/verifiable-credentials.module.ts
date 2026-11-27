import { Module } from '@nestjs/common';
import { VerifiableCredentialsController } from './verifiable-credentials.controller';
import { VerifiableCredentialsService } from './verifiable-credentials.service';

@Module({
  controllers: [VerifiableCredentialsController],
  providers: [VerifiableCredentialsService],
  exports: [VerifiableCredentialsService],
})
export class VerifiableCredentialsModule {}

