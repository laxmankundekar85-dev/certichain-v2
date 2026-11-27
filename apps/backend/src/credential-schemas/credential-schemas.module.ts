import { Module } from '@nestjs/common';
import { CredentialSchemasController } from './credential-schemas.controller';
import { CredentialSchemasService } from './credential-schemas.service';

@Module({
  controllers: [CredentialSchemasController],
  providers: [CredentialSchemasService],
  exports: [CredentialSchemasService],
})
export class CredentialSchemasModule {}

