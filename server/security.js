import { consumeRateLimit } from './db.js';

const buckets = new Map();
let lastCleanup = 0;

/** 所有响应统一补上基础安全头，生产环境再追加 CSP。 */
export function securityHeaders(_request, response, next) {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (process.env.NODE_ENV === 'production') {
    response.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; connect-src 'self'; font-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
    );
  }
  next();
}

/** 简单的内存令牌桶，按 IP 或用户维度限制短时间内的请求次数。 */
export function createRateLimiter({ name, windowMs, max, key = (request) => request.ip }) {
  return (request, response, next) => {
    const now = Date.now();
    if (now - lastCleanup > 60_000) {
      lastCleanup = now;
      for (const [bucketKey, bucket] of buckets) {
        if (bucket.resetAt <= now) buckets.delete(bucketKey);
      }
    }
    const bucketKey = `${name}:${key(request) || 'unknown'}`;
    const current = buckets.get(bucketKey);
    if (!current || current.resetAt <= now) {
      buckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
      return next();
    }
    current.count += 1;
    if (current.count > max) {
      response.setHeader('Retry-After', String(Math.ceil((current.resetAt - now) / 1000)));
      return response.status(429).json({ message: '请求过于频繁，请稍后再试' });
    }
    return next();
  };
}

/** 生产多实例用的数据库计数桶；失败时 fail closed。 */
export function createDatabaseRateLimiter({ name, windowMs, max, key = (request) => request.ip }) {
  return async (request, response, next) => {
    try {
      const result = await consumeRateLimit({
        bucketKey: `${name}:${key(request) || 'unknown'}`,
        windowMs,
        max,
      });
      if (!result.allowed) {
        response.setHeader('Retry-After', String(result.retryAfter));
        return response.status(429).json({ message: '请求过于频繁，请稍后再试' });
      }
      return next();
    } catch (error) {
      return next(error);
    }
  };
}
