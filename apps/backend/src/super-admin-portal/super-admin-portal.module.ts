import { Module } from '@nestjs/common';
import { BlockchainModule } from '../blockchain/blockchain.module';
import { BlockchainV3Module } from '../blockchain-v3/blockchain-v3.module';
import { JobsModule } from '../jobs/jobs.module';
import { SuperAdminPortalController } from './super-admin-portal.controller';
import { SuperAdminPortalService } from './super-admin-portal.service';

@Module({
  imports: [BlockchainModule, BlockchainV3Module, JobsModule],
  controllers: [SuperAdminPortalController],
  providers: [SuperAdminPortalService],
  exports: [SuperAdminPortalService],
})
export class SuperAdminPortalModule {}
