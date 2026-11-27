import { Controller, Get, Headers, Res, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { MetricsService } from './metrics.service';

@ApiTags('observability')
@Controller()
export class MetricsController {
  constructor(
    private readonly metrics: MetricsService,
    private readonly config: ConfigService,
  ) {}

  @Get('metrics')
  @Public()
  @ApiOperation({ summary: 'Prometheus metrics exposition endpoint' })
  async getMetrics(
    @Res() res: Response,
    @Headers('authorization') authHeader?: string,
  ) {
    const requiredToken = this.config.get<string>('METRICS_BEARER_TOKEN');
    if (requiredToken && authHeader !== `Bearer ${requiredToken}`) {
      throw new UnauthorizedException('Invalid metrics bearer token');
    }
    const body = await this.metrics.getPrometheusText();
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.send(body);
  }

  @Get('v3/observability/summary')
  @ApiBearerAuth('access-token')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Runtime observability summary for Super Admin monitoring' })
  getSummary() {
    return this.metrics.getSummary();
  }
}
