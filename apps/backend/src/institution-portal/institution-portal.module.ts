import { Module } from '@nestjs/common';
import { InstitutionPortalController } from './institution-portal.controller';
import { InstitutionPortalService } from './institution-portal.service';

@Module({
  controllers: [InstitutionPortalController],
  providers: [InstitutionPortalService],
  exports: [InstitutionPortalService],
})
export class InstitutionPortalModule {}
