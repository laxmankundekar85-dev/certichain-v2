import { Module } from '@nestjs/common';
import { BlockchainV3Module } from '../blockchain-v3/blockchain-v3.module';
import { InstitutionsController } from './institutions.controller';
import { InstitutionsService } from './institutions.service';

@Module({
  imports: [BlockchainV3Module],
  controllers: [InstitutionsController],
  providers: [InstitutionsService],
  exports: [InstitutionsService],
})
export class InstitutionsModule { }
