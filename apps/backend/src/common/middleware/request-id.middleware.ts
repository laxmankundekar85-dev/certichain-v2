import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { requestContextStorage } from '../utils/request-context';

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  const correlationId = incoming && incoming.trim().length > 0 ? incoming.trim() : randomUUID();

  res.setHeader('x-request-id', correlationId);
  (req as Request & { correlationId?: string }).correlationId = correlationId;

  requestContextStorage.run({ correlationId, ipAddress: req.ip }, () => {
    next();
  });
}

