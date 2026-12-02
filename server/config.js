import dotenv from 'dotenv';

dotenv.config();

function integer(value, fallback, { min = 1, max = 65535 } = {}) {
  const parsed = Number(value ?? fallback);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`配置项必须是 ${min}–${max} 的整数：${value}`);
  }
  return parsed;
}

export function validateConfig(env = process.env) {
  const isProduction = env.NODE_ENV === 'production';
  const dbName = env.DB_NAME || 'zhixu_learning';
  if (!/^[A-Za-z0-9_]+$/.test(dbName)) throw new Error('DB_NAME 只能包含字母、数字和下划线');
  const apiPort = integer(env.API_PORT, 3002);
  const dbPort = integer(env.DB_PORT, 3306);
  const rateLimitBackend = env.RATE_LIMIT_BACKEND || (isProduction ? 'mysql' : 'memory');
  if (!['memory', 'mysql'].includes(rateLimitBackend)) {
    throw new Error('RATE_LIMIT_BACKEND 只能是 memory 或 mysql');
  }
  const webOrigins = (env.WEB_ORIGIN || 'http://127.0.0.1:5173,http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  for (const origin of webOrigins) {
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`WEB_ORIGIN 不是有效地址：${origin}`);
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error(`WEB_ORIGIN 只支持 HTTP(S)：${origin}`);
    }
    if (isProduction && parsed.protocol !== 'https:' && env.ALLOW_INSECURE_ORIGIN !== '1') {
      throw new Error(
        '生产环境 WEB_ORIGIN 必须是 HTTPS；如确认由 HTTPS 反向代理终止，可设 ALLOW_INSECURE_ORIGIN=1'
      );
    }
  }
  if (isProduction) {
    const missing = [
      ['DB_HOST', env.DB_HOST],
      ['DB_NAME', env.DB_NAME],
      ['DB_USER', env.DB_USER],
      ['DB_PASSWORD', env.DB_PASSWORD],
      ['WEB_ORIGIN', env.WEB_ORIGIN],
    ]
      .filter(([, value]) => !value)
      .map(([name]) => name);
    if (missing.length) throw new Error(`生产环境缺少配置：${missing.join('、')}`);
  }
  return {
    isProduction,
    apiHost: env.API_HOST || '127.0.0.1',
    apiPort,
    webOrigins,
    trustProxy: env.TRUST_PROXY ? Number(env.TRUST_PROXY) : 1,
    secureCookies: isProduction || env.COOKIE_SECURE === '1',
    adminEmails: env.ADMIN_EMAILS || 'dgjin@qq.com',
    db: {
      host: env.DB_HOST || '127.0.0.1',
      port: dbPort,
      name: dbName,
      user: env.DB_USER || 'root',
      password: env.DB_PASSWORD || '',
      rootPassword: env.DB_ROOT_PASSWORD || '',
      skipCreate: env.DB_SKIP_CREATE === '1',
    },
    metricsToken: env.METRICS_TOKEN || '',
    rateLimitBackend,
    visualRenderEnabled:
      env.VISUAL_RENDER_ENABLED === '1' || (!isProduction && env.VISUAL_RENDER_ENABLED !== '0'),
    version: env.APP_VERSION || '0.1.0',
  };
}

export const config = validateConfig();
