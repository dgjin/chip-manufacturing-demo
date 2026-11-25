import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

let cachedKey;

function getEncryptionKey() {
  if (cachedKey) return cachedKey;
  const configuredSecret = process.env.AI_CONFIG_SECRET?.trim();
  if (configuredSecret) {
    cachedKey = createHash('sha256').update(configuredSecret).digest();
    return cachedKey;
  }

  const directory = path.resolve(process.cwd(), '.data');
  const secretPath = path.join(directory, 'model-config.key');
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  try {
    writeFileSync(secretPath, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  cachedKey = createHash('sha256').update(readFileSync(secretPath, 'utf8').trim()).digest();
  return cachedKey;
}

export function encryptApiKey(apiKey) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(apiKey, 'utf8'), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), encrypted]
    .map((part) => (Buffer.isBuffer(part) ? part.toString('base64url') : part))
    .join('.');
}

export function decryptApiKey(payload) {
  const [version, iv, tag, encrypted] = payload.split('.');
  if (version !== 'v1' || !iv || !tag || !encrypted) throw new Error('模型密钥无法解密');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(iv, 'base64url')
  );
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}
