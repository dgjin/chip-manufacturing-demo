import { randomUUID } from 'node:crypto';
import { config } from './config.js';
import { recordHttp } from './metrics.js';

function write(level, message, fields = {}) {
  const payload = {
    ts: new Date().toISOString(),
    level,
    message,
    ...fields,
  };
  const line = config.isProduction
    ? JSON.stringify(payload)
    : `[${level}] ${message}${Object.keys(fields).length ? ` ${JSON.stringify(fields)}` : ''}`;
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  info: (message, fields) => write('info', message, fields),
  warn: (message, fields) => write('warn', message, fields),
  error: (message, fields) => write('error', message, fields),
};

export function requestLogger(request, response, next) {
  const incoming = request.get('x-request-id');
  const requestId = /^[A-Za-z0-9._-]{1,80}$/.test(incoming || '') ? incoming : randomUUID();
  request.requestId = requestId;
  response.setHeader('X-Request-Id', requestId);
  const started = process.hrtime.bigint();
  response.on('finish', () => {
    recordHttp(response.statusCode);
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
    logger[response.statusCode >= 500 ? 'error' : 'info']('http_request', {
      requestId,
      method: request.method,
      path: request.path,
      status: response.statusCode,
      durationMs: Math.round(durationMs),
      ip: request.ip,
    });
  });
  next();
}
