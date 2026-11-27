import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request } from 'express';
import { getRequestContext } from '../utils/request-context';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request>();
    const { method, url } = req;
    const start = Date.now();
    const correlationId = getRequestContext()?.correlationId ?? '-';

    return next.handle().pipe(
      tap(() => {
        const statusCode = context.switchToHttp().getResponse<{ statusCode: number }>().statusCode;
        const duration = Date.now() - start;
        this.logger.log(`[${correlationId}] ${method} ${url} → ${statusCode} (${duration}ms)`);
      }),
    );
  }
}
