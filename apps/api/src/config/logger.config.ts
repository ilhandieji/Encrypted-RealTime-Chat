import { randomUUID } from 'node:crypto';
import type { Params } from 'nestjs-pino';
import { NodeEnv } from './env.validation.js';

const REQUEST_ID_HEADER = 'x-request-id';

export function buildLoggerConfig(nodeEnv: NodeEnv): Params {
  const isDev = nodeEnv === NodeEnv.Development;
  return {
    pinoHttp: {
      level: isDev ? 'debug' : 'info',
      // Pretty, single-line logs locally; raw JSON in production for log collectors.
      transport: isDev
        ? { target: 'pino-pretty', options: { singleLine: true } }
        : undefined,
      // Never write credentials into logs.
      redact: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
      ],
      genReqId: (req, res) => {
        const incoming = req.headers[REQUEST_ID_HEADER];
        const id = typeof incoming === 'string' ? incoming : randomUUID();
        res.setHeader(REQUEST_ID_HEADER, id);
        return id;
      },
    },
  };
}
