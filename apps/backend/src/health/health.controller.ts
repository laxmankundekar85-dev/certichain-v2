import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { Public } from '../common/decorators/public.decorator';

export interface HealthStatus {
  status: 'ok' | 'degraded' | 'error';
  timestamp: string;
  uptime: number;
  version: string;
  environment: string;
  services: {
    database: 'connected' | 'disconnected';
    redis: 'connected' | 'disconnected';
    api: 'ok';
  };
  blockchain: {
    network: string;
    contractConfigured: boolean;
  };
}

/**
 * HealthController — public endpoint for infrastructure health checks.
 * GET /api/health → Returns service status (HTTP 200 if DB connected, 503 otherwise).
 * GET /api/health/ping → Simple liveness probe.
 */
@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Health check',
    description: 'Returns the current health status of the API, PostgreSQL, and Redis.',
  })
  @ApiResponse({ status: 200, description: 'Database is connected and API is healthy.' })
  @ApiResponse({ status: 503, description: 'Required database service is unavailable.' })
  async getHealth(
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ success: boolean; data: HealthStatus }> {
    const dbStatus = await this.checkDatabase();
    const redisStatus = await this.checkRedis();

    const contractAddress = this.config.get<string>(
      'CONTRACT_ADDRESS',
      '0x0000000000000000000000000000000000000000',
    );
    const contractConfigured =
      contractAddress !== '' &&
      contractAddress !== '0x0000000000000000000000000000000000000000';

    const isHealthy = dbStatus === 'connected';
    const overallStatus: HealthStatus['status'] = !isHealthy
      ? 'error'
      : redisStatus === 'connected'
        ? 'ok'
        : 'degraded';

    res.status(isHealthy ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);

    return {
      success: isHealthy,
      data: {
        status: overallStatus,
        timestamp: new Date().toISOString(),
        uptime: Math.floor(process.uptime()),
        version: '2.0.0',
        environment: this.config.get<string>('NODE_ENV', 'development'),
        services: {
          database: dbStatus,
          redis: redisStatus,
          api: 'ok',
        },
        blockchain: {
          network: this.config.get<string>('BLOCKCHAIN_NETWORK', 'hardhat-local'),
          contractConfigured,
        },
      },
    };
  }

  @Get('ping')
  @ApiOperation({ summary: 'Simple ping — returns pong immediately' })
  ping(): { message: string; timestamp: string } {
    return {
      message: 'pong',
      timestamp: new Date().toISOString(),
    };
  }

  private async checkDatabase(): Promise<'connected' | 'disconnected'> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return 'connected';
    } catch {
      return 'disconnected';
    }
  }

  private async checkRedis(): Promise<'connected' | 'disconnected'> {
    const host = this.config.get<string>('REDIS_HOST', 'localhost');
    const port = this.config.get<number>('REDIS_PORT', 6379);
    const password = this.config.get<string>('REDIS_PASSWORD');

    const redis = new Redis({
      host,
      port,
      password: password || undefined,
      lazyConnect: true,
      connectTimeout: 1000,
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });

    // Attach no-op error listener so unhandled error events do not crash Node
    redis.on('error', () => undefined);

    try {
      await redis.connect();
      const pong = await redis.ping();
      return pong === 'PONG' ? 'connected' : 'disconnected';
    } catch {
      return 'disconnected';
    } finally {
      redis.disconnect();
    }
  }
}
