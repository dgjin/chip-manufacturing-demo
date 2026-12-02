// 模型密钥加密：Worker 没有文件系统，密钥材料来自 AI_CONFIG_SECRET。
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { HttpError } from '../../server/errors.js';

function encryptionKey(secret) {
  if (!secret || secret.length < 16) {
    throw new HttpError(
      500,
      '服务端缺少 AI_CONFIG_SECRET（至少 16 个字符），无法加密用户密钥；请用 wrangler secret put 配置'
    );
  }
  return createHash('sha256').update(secret).digest();
}

export function encryptApiKey(apiKey, secret) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(apiKey, 'utf8'), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), encrypted]
    .map((part) => (Buffer.isBuffer(part) ? part.toString('base64url') : part))
    .join('.');
}

export function decryptApiKey(payload, secret) {
  const [version, iv, tag, encrypted] = payload.split('.');
  if (version !== 'v1' || !iv || !tag || !encrypted) throw new Error('模型密钥无法解密');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    encryptionKey(secret),
    Buffer.from(iv, 'base64url')
  );
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}
