import { describe, expect, it } from 'vitest';
import { validateConfig } from './config.js';

const productionEnv = {
  NODE_ENV: 'production',
  DB_HOST: 'db.internal',
  DB_NAME: 'zhixu_learning',
  DB_USER: 'zhixu',
  DB_PASSWORD: 'secret-password',
  WEB_ORIGIN: 'https://learn.example.com',
};

describe('validateConfig', () => {
  it('accepts a complete production configuration', () => {
    const config = validateConfig(productionEnv);
    expect(config.isProduction).toBe(true);
    expect(config.secureCookies).toBe(true);
    expect(config.webOrigins).toEqual(['https://learn.example.com']);
    expect(config.visualRenderEnabled).toBe(false);
    expect(config.rateLimitBackend).toBe('mysql');
    expect(
      validateConfig({ ...productionEnv, VISUAL_RENDER_ENABLED: '1' }).visualRenderEnabled
    ).toBe(true);
  });

  it('rejects missing production secrets and insecure origins', () => {
    expect(() =>
      validateConfig({ NODE_ENV: 'production', WEB_ORIGIN: 'https://x.test' })
    ).toThrow();
    expect(() =>
      validateConfig({ ...productionEnv, WEB_ORIGIN: 'http://learn.example.com' })
    ).toThrow();
  });

  it('rejects an unknown rate limit backend', () => {
    expect(() => validateConfig({ ...productionEnv, RATE_LIMIT_BACKEND: 'redis' })).toThrow();
    expect(validateConfig({ RATE_LIMIT_BACKEND: 'memory' }).rateLimitBackend).toBe('memory');
  });

  it('rejects invalid ports and database names', () => {
    expect(() => validateConfig({ ...productionEnv, API_PORT: '70000' })).toThrow();
    expect(() => validateConfig({ ...productionEnv, DB_NAME: 'bad-name' })).toThrow();
  });
});
