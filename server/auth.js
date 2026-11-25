import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const SESSION_COOKIE = 'zhixu_session';
const SESSION_MAX_AGE = 60 * 60 * 24 * 30;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const derivedKey = await scryptAsync(password, salt, 64);
  return `scrypt$16384$8$1$${salt.toString('base64url')}$${derivedKey.toString('base64url')}`;
}

export async function verifyPassword(password, storedHash) {
  const [algorithm, n, r, p, salt, expected] = storedHash.split('$');
  if (algorithm !== 'scrypt' || !salt || !expected) return false;
  const derivedKey = await scryptAsync(password, Buffer.from(salt, 'base64url'), 64, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  const expectedBuffer = Buffer.from(expected, 'base64url');
  return derivedKey.length === expectedBuffer.length && timingSafeEqual(derivedKey, expectedBuffer);
}

export function createSessionToken() {
  return randomBytes(32).toString('base64url');
}

export function setSessionCookie(response, token, secure = false) {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${SESSION_MAX_AGE}`,
  ];
  if (secure) parts.push('Secure');
  response.append('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(response, secure = false) {
  const parts = [`${SESSION_COOKIE}=`, 'HttpOnly', 'SameSite=Lax', 'Path=/', 'Max-Age=0'];
  if (secure) parts.push('Secure');
  response.append('Set-Cookie', parts.join('; '));
}

export function getSessionToken(request) {
  const cookies = request.headers.cookie || '';
  for (const item of cookies.split(';')) {
    const [name, ...value] = item.trim().split('=');
    if (name === SESSION_COOKIE) return value.join('=');
  }
  return null;
}

export function getSessionMaxAge() {
  return SESSION_MAX_AGE;
}
