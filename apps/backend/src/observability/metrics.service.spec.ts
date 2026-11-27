import { MetricsService } from './metrics.service';

describe('MetricsService', () => {
  it('records HTTP requests and exposes Prometheus exposition format', async () => {
    const service = new MetricsService();
    service.recordHttpRequest('GET', '/api/health', 200, 0.025);

    const text = await service.getPrometheusText();
    expect(text).toContain('certichain_http_requests_total');
    expect(text).toContain('/api/health');

    const summary = await service.getSummary();
    expect(summary.prometheusEndpoint).toBe('/api/metrics');
    expect(summary.metricCount).toBeGreaterThan(0);
  });
});

