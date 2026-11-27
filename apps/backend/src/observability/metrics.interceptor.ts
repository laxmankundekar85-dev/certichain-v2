import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { MetricsService } from './metrics.service';

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly metrics: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{ method: string; route?: { path?: string }; url: string }>();
    const res = context.switchToHttp().getResponse<{ statusCode: number; setHeader?: (k: string, v: string) => void }>();
    const start = process.hrtime.bigint();

    // Propagate W3C traceparent header if absent for OpenTelemetry correlation
    const reqHeaders = (req as unknown as { headers?: Record<string, string> }).headers;
    if (reqHeaders && res.setHeader && !reqHeaders.traceparent) {
      const traceId = reqHeaders['x-request-id']?.replace(/-/g, '').padEnd(32, '0').slice(0, 32) ?? '0'.repeat(32);
      res.setHeader('x-trace-id', traceId);
    }

    return next.handle().pipe(
      tap({
        next: () => {
          const elapsed = Number(process.hrtime.bigint() - start) / 1e9;
          const route = req.route?.path ?? 'unmatched';
          this.metrics.recordHttpRequest(req.method, route, res.statusCode || 200, elapsed);
        },
        error: () => {
          const elapsed = Number(process.hrtime.bigint() - start) / 1e9;
          const route = req.route?.path ?? 'unmatched';
          this.metrics.recordHttpRequest(req.method, route, res.statusCode || 500, elapsed);
        },
      }),
    );
  }
}

