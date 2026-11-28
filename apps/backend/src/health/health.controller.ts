import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { Response } from 'express';
import Redis, { RedisOptions } from 'ioredis';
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
    summary: 'Comprehensive health check',
    description: 'Returns the health status of API, PostgreSQL, Redis, and blockchain config.',
  })
  @ApiResponse({ status: 200, description: 'Database is connected and API is healthy.' })
  @ApiResponse({ status: 503, description: 'Required database service is unavailable.' })
  async getHealth(
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ success: boolean; data: HealthStatus }> {
    const [dbStatus, redisStatus] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
    ]);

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
        version: '3.0.0-phase1',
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

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe — confirms Node process is responsive' })
  @ApiResponse({ status: 200, description: 'Process is alive.' })
  getLive(): { status: 'live'; timestamp: string; uptime: number } {
    return {
      status: 'live',
      timestamp: new Date().toISOString(),
      uptime: Math.floor(process.uptime()),
    };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe — confirms PostgreSQL is ready to accept traffic' })
  @ApiResponse({ status: 200, description: 'Service is ready.' })
  @ApiResponse({ status: 503, description: 'Database is not ready.' })
  async getReady(
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ success: boolean; data: { status: 'ready' | 'not_ready'; database: string; redis: string } }> {
    const [dbStatus, redisStatus] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
    ]);
    const ready = dbStatus === 'connected';
    res.status(ready ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);

    return {
      success: ready,
      data: {
        status: ready ? 'ready' : 'not_ready',
        database: dbStatus,
        redis: redisStatus,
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
    const redisUrl = this.config.get<string>('REDIS_URL');
    const host = this.config.get<string>('REDIS_HOST', 'localhost');
    const port = this.config.get<number>('REDIS_PORT', 6379);
    const password = this.config.get<string>('REDIS_PASSWORD');
    const useTls =
      this.config.get<string>('REDIS_TLS') === 'true' || Boolean(redisUrl?.startsWith('rediss://'));

    const commonOpts: RedisOptions = {
      lazyConnect: true,
      connectTimeout: 2000,
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false,
      retryStrategy: () => null,
      ...(useTls ? { tls: { rejectUnauthorized: false } } : {}),
    };

    const redis = redisUrl
      ? new Redis(redisUrl, commonOpts)
      : new Redis({
          ...commonOpts,
          host,
          port,
          password: password || undefined,
        });

    redis.on('error', () => undefined);

    let timer: NodeJS.Timeout | undefined;
    try {
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Redis probe timeout')), 2500);
        timer.unref?.();
      });

      await Promise.race([
        (async () => {
          await redis.connect();
          const pong = await redis.ping();
          if (pong !== 'PONG') throw new Error('Unexpected PING response');
        })(),
        timeoutPromise,
      ]);

      return 'connected';
    } catch {
      return 'disconnected';
    } finally {
      if (timer) clearTimeout(timer);
      redis.disconnect(false);
    }
  }
}
