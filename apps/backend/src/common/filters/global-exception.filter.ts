import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';

/**
 * GlobalExceptionFilter — catches ALL unhandled exceptions.
 *
 * Converts:
 * - NestJS HttpExceptions → structured API error response
 * - Prisma errors → user-friendly messages (hides DB internals)
 * - Unexpected errors → generic 500 response
 *
 * Never leaks stack traces or database internals in production.
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let errorCode = 'INTERNAL_SERVER_ERROR';
    let message: string | string[] = 'An unexpected error occurred';

    // ── Handle NestJS HTTP exceptions ────────────────────────────
    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const resp = exceptionResponse as Record<string, unknown>;
        if (typeof resp.message === 'string' || Array.isArray(resp.message)) {
          message = resp.message as string | string[];
        }
        errorCode = (typeof resp.error === 'string' ? resp.error : undefined) || HttpStatus[statusCode];
      }
    }

    // ── Handle Prisma errors ────────────────────────────────────
    else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      this.logger.warn(`Prisma error ${exception.code}: ${exception.message}`);
      switch (exception.code) {
        case 'P2002':
          statusCode = HttpStatus.CONFLICT;
          errorCode = 'DUPLICATE_ENTRY';
          message = 'A record with this value already exists';
          break;
        case 'P2025':
          statusCode = HttpStatus.NOT_FOUND;
          errorCode = 'RECORD_NOT_FOUND';
          message = 'The requested record was not found';
          break;
        case 'P2003':
          statusCode = HttpStatus.BAD_REQUEST;
          errorCode = 'FOREIGN_KEY_CONSTRAINT';
          message = 'Related record not found';
          break;
        default:
          statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
          errorCode = 'DATABASE_ERROR';
          message = 'A database error occurred';
      }
    }

    // ── Unexpected errors ──────────────────────────────────────
    else if (exception instanceof Error) {
      this.logger.error(
        `Unhandled exception on ${request.method} ${request.url}`,
        exception.stack,
      );
    }

    response.status(statusCode).json({
      success: false,
      error: {
        code: errorCode,
        message,
        statusCode,
      },
      path: request.url,
      timestamp: new Date().toISOString(),
    });
  }
}

