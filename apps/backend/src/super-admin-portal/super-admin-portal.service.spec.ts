import { FraudAlertStatus, UserRole } from '@prisma/client';
import { SuperAdminPortalService } from './super-admin-portal.service';

describe('SuperAdminPortalService', () => {
  const makeService = () => {
    const prisma: any = {
      fraudAlert: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
      certificate: { groupBy: jest.fn().mockResolvedValue([]), findMany: jest.fn().mockResolvedValue([]) },
      certificateTransaction: {
        count: jest.fn().mockResolvedValue(4),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'tx-1',
            txStatus: 'FAILED',
            txHash: null,
            attemptCount: 2,
            errorMessage: 'InstitutionNotFound',
            updatedAt: new Date(),
            certificate: {
              certificateId: 'CERT-DEC-2026-ZPMA36',
              status: 'FAILED',
              contractVersion: 'V3',
              institutionId: 'inst-1',
            },
          },
        ]),
      },
      verificationLog: { groupBy: jest.fn().mockResolvedValue([]) },
      $queryRaw: jest.fn().mockResolvedValue([1]),
    };
    const audit: any = { log: jest.fn().mockResolvedValue(undefined) };
    const notifications: any = { notifyRole: jest.fn().mockResolvedValue(undefined) };
    const config: any = { get: jest.fn() };
    const blockchain: any = { isConfigured: () => true, getContractAddress: () => '0xV2' };
    const storage: any = { getActiveProvider: () => 'local' };
    const issuanceJobs: any = { isRedisQueueActive: () => false };
    const blockchainV3: any = {
      isV3Configured: () => true,
      getV3Address: () => '0xV3',
      validateChainId: jest.fn().mockResolvedValue({ chainId: 11155111, blockNumber: 123, reachable: true }),
      getCredentialSafe: jest.fn().mockResolvedValue(null),
    };

    return {
      service: new SuperAdminPortalService(
        prisma,
        audit,
        notifications,
        config,
        blockchain,
        storage,
        issuanceJobs,
        blockchainV3,
      ),
      prisma,
    };
  };

  const superAdmin: any = { id: 'sa-1', email: 'sa@certichain.dev', role: UserRole.SUPER_ADMIN, isActive: true };

  it('creates fraud alert for repeated failed transactions without auto-revoking', async () => {
    const { service, prisma } = makeService();
    prisma.fraudAlert.create.mockImplementation(async ({ data }: any) => ({ id: 'fa-1', ...data }));

    const result = await service.runFraudScan(superAdmin);
    expect(result.newAlertsCreated).toBe(1);
    expect(result.createdAlerts[0].category).toBe('REPEATED_FAILED_TRANSACTIONS');
  });

  it('reconciliation report inspects FAILED tx read-only without auto-retrying', async () => {
    const { service } = makeService();
    const report = await service.getReconciliationReport();
    expect(report.summary.failed).toBe(1);
    expect(report.items[0].recommendation).toContain('never auto-retried');
  });

  it('system health distinguishes degraded services when Redis is disconnected', async () => {
    const { service } = makeService();
    const health = await service.getSystemHealth();
    expect(health.overall).toBe('DEGRADED');
    expect(health.services.some(s => s.name.includes('PostgreSQL') && s.status === 'HEALTHY')).toBe(true);
  });
});
