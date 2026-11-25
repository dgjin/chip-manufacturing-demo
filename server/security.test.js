import { describe, expect, it } from 'vitest';
import { createRateLimiter, securityHeaders } from './security.js';

function createResponse() {
  return {
    headers: {},
    statusCode: 200,
    body: null,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

describe('securityHeaders', () => {
  it('sets baseline headers and calls next', () => {
    const response = createResponse();
    let called = 0;
    securityHeaders({}, response, () => {
      called += 1;
    });
    expect(called).toBe(1);
    expect(response.headers['X-Content-Type-Options']).toBe('nosniff');
    expect(response.headers['X-Frame-Options']).toBe('DENY');
  });
});

describe('createRateLimiter', () => {
  it('allows requests up to the limit and then returns 429', () => {
    const limiter = createRateLimiter({
      name: `test-${Math.random()}`,
      windowMs: 60_000,
      max: 2,
      key: () => 'client-a',
    });
    let allowed = 0;
    const next = () => {
      allowed += 1;
    };
    const first = createResponse();
    const second = createResponse();
    const third = createResponse();
    limiter({}, first, next);
    limiter({}, second, next);
    limiter({}, third, next);
    expect(allowed).toBe(2);
    expect(third.statusCode).toBe(429);
    expect(third.body?.message).toContain('频繁');
    expect(third.headers['Retry-After']).toBeDefined();
  });

  it('keeps separate buckets for different keys', () => {
    const limiter = createRateLimiter({
      name: `test-${Math.random()}`,
      windowMs: 60_000,
      max: 1,
      key: (request) => request.key,
    });
    let allowed = 0;
    const next = () => {
      allowed += 1;
    };
    limiter({ key: 'a' }, createResponse(), next);
    limiter({ key: 'b' }, createResponse(), next);
    const blocked = createResponse();
    limiter({ key: 'a' }, blocked, next);
    expect(allowed).toBe(2);
    expect(blocked.statusCode).toBe(429);
  });
});
