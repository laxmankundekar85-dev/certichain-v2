import { HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  let controller: HealthController;
  let prismaService: { $queryRaw: jest.Mock };

  beforeEach(async () => {
    prismaService = {
      $queryRaw: jest.fn(),
    };

    const configMock = {
      get: jest.fn((key: string, defaultValue?: unknown) => {
        const values: Record<string, unknown> = {
          NODE_ENV: 'test',
          BLOCKCHAIN_NETWORK: 'hardhat-local',
          CONTRACT_ADDRESS: '0x0000000000000000000000000000000000000000',
          REDIS_HOST: '127.0.0.1',
          REDIS_PORT: 6399, // unreachable test port so test never hangs
        };
        return key in values ? values[key] : defaultValue;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: PrismaService, useValue: prismaService },
        { provide: ConfigService, useValue: configMock },
      ],
    }).compile();

    controller = module.get<HealthController>(HealthController);
  });

  it('should return pong from ping()', () => {
    const result = controller.ping();
    expect(result.message).toBe('pong');
    expect(typeof result.timestamp).toBe('string');
  });

  it('should return live status from getLive()', () => {
    const result = controller.getLive();
    expect(result.status).toBe('live');
    expect(typeof result.uptime).toBe('number');
  });

  it('should return 200 ready when database succeeds', async () => {
    prismaService.$queryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);
    const statusMock = jest.fn();
    const res = { status: statusMock } as unknown as Response;

    const result = await controller.getReady(res);
    expect(statusMock).toHaveBeenCalledWith(HttpStatus.OK);
    expect(result.success).toBe(true);
    expect(result.data.status).toBe('ready');
  });

  it('should return 200 and connected database status when DB succeeds', async () => {
    prismaService.$queryRaw.mockResolvedValueOnce([{ '?column?': 1 }]);
    const statusMock = jest.fn();
    const res = { status: statusMock } as unknown as Response;

    const result = await controller.getHealth(res);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.OK);
    expect(result.success).toBe(true);
    expect(result.data.services.database).toBe('connected');
    expect(result.data.services.api).toBe('ok');
    expect(result.data.blockchain.contractConfigured).toBe(false);
  });

  it('should return 503 and error status when DB query fails', async () => {
    prismaService.$queryRaw.mockRejectedValueOnce(new Error('Connection refused'));
    const statusMock = jest.fn();
    const res = { status: statusMock } as unknown as Response;

    const result = await controller.getHealth(res);

    expect(statusMock).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(result.success).toBe(false);
    expect(result.data.status).toBe('error');
    expect(result.data.services.database).toBe('disconnected');
  });
});

