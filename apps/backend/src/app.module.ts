import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { HealthModule } from './health/health.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { InstitutionsModule } from './institutions/institutions.module';
import { StudentsModule } from './students/students.module';
import { CertificatesModule } from './certificates/certificates.module';
import { VerificationModule } from './verification/verification.module';
import { BlockchainModule } from './blockchain/blockchain.module';
import { StorageModule } from './storage/storage.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AuditModule } from './audit/audit.module';
import { NotificationsModule } from './notifications/notifications.module';
import { JobsModule } from './jobs/jobs.module';
import { CredentialTypesModule } from './credential-types/credential-types.module';
import { CredentialSchemasModule } from './credential-schemas/credential-schemas.module';
import { CredentialTemplatesModule } from './credential-templates/credential-templates.module';
import { CredentialLifecycleModule } from './credential-lifecycle/credential-lifecycle.module';
import { IssuersModule } from './issuers/issuers.module';
import { BulkIssuanceModule } from './bulk-issuance/bulk-issuance.module';
import { BlockchainV3Module } from './blockchain-v3/blockchain-v3.module';
import { ObservabilityModule } from './observability/observability.module';
import { VerifiableCredentialsModule } from './verifiable-credentials/verifiable-credentials.module';
import { EmployerPortalModule } from './employer-portal/employer-portal.module';
import { StudentPortalModule } from './student-portal/student-portal.module';
import { InstitutionPortalModule } from './institution-portal/institution-portal.module';
import { SuperAdminPortalModule } from './super-admin-portal/super-admin-portal.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';
import { appConfig, validateConfig } from './config/app.config';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.local', '../../.env', '../../.env.local'],
      load: [appConfig],
      validate: validateConfig,
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),
    PrismaModule,
    AuditModule,
    StorageModule,
    NotificationsModule,
    BlockchainModule,
    JobsModule,
    HealthModule,
    AuthModule,
    UsersModule,
    InstitutionsModule,
    StudentsModule,
    CertificatesModule,
    VerificationModule,
    AnalyticsModule,
    CredentialTypesModule,
    CredentialSchemasModule,
    CredentialTemplatesModule,
    CredentialLifecycleModule,
    IssuersModule,
    BulkIssuanceModule,
    BlockchainV3Module,
    ObservabilityModule,
    VerifiableCredentialsModule,
    EmployerPortalModule,
    StudentPortalModule,
    InstitutionPortalModule,
    SuperAdminPortalModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
