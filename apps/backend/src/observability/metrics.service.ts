import { Injectable } from '@nestjs/common';
import {
  Counter,
  Histogram,
  Registry,
  collectDefaultMetrics,
} from 'prom-client';

@Injectable()
export class MetricsService {
  private readonly registry = new Registry();
  readonly httpRequestsTotal: Counter<string>;
  readonly httpErrorsTotal: Counter<string>;
  readonly httpRequestDurationSeconds: Histogram<string>;

  constructor() {
    this.registry.setDefaultLabels({ service: 'certichain-backend' });
    collectDefaultMetrics({ register: this.registry });

    this.httpRequestsTotal = new Counter({
      name: 'certichain_http_requests_total',
      help: 'Total HTTP requests handled by CertiChain API',
      labelNames: ['method', 'route', 'status_code'],
      registers: [this.registry],
    });

    this.httpErrorsTotal = new Counter({
      name: 'certichain_http_errors_total',
      help: 'Total HTTP 4xx/5xx responses handled by CertiChain API',
      labelNames: ['method', 'route', 'status_code'],
      registers: [this.registry],
    });

    this.httpRequestDurationSeconds = new Histogram({
      name: 'certichain_http_request_duration_seconds',
      help: 'HTTP request latency in seconds',
      labelNames: ['method', 'route', 'status_code'],
      buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
      registers: [this.registry],
    });
  }

  recordHttpRequest(method: string, route: string, statusCode: number, durationSeconds: number) {
    const labels = {
      method,
      route,
      status_code: String(statusCode),
    };
    this.httpRequestsTotal.inc(labels);
    if (statusCode >= 400) {
      this.httpErrorsTotal.inc(labels);
    }
    this.httpRequestDurationSeconds.observe(labels, durationSeconds);
  }

  async getPrometheusText(): Promise<string> {
    return this.registry.metrics();
  }

  async getSummary() {
    const metrics = await this.registry.getMetricsAsJSON();
    return {
      uptimeSeconds: Math.round(process.uptime()),
      memoryRssMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      metricCount: metrics.length,
      prometheusEndpoint: '/api/metrics',
    };
  }
}

