import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const logger = new Logger('HTTP');

/**
 * Express middleware: gives every request an id (also sent back as X-Request-Id, so a
 * user can quote it in a bug report) and logs ONE line when it finishes.
 * Privacy-first: no IP address, no query string, no headers, no bodies (they could
 * contain tokens or encrypted payloads) — only method, path, status and duration.
 */
export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const id = randomUUID();
  const started = performance.now();
  res.setHeader('X-Request-Id', id);
  res.on('finish', () => {
    if (process.env.NODE_ENV === 'test') return;
    const ms = Math.round(performance.now() - started);
    logger.log(`${req.method} ${req.path} ${res.statusCode} ${ms}ms id=${id}`);
  });
  next();
}
