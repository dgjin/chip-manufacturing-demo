// DNS 解析在 Cloudflare Workers 上不可用：导入失败时返回 null，调用方退化为静态校验。
let lookupPromise;
async function resolveHost(host) {
  if (!lookupPromise) {
    lookupPromise = import('node:dns/promises').then((mod) => mod.lookup).catch(() => null);
  }
  const lookupFn = await lookupPromise;
  if (!lookupFn) return null;
  return lookupFn(host, { all: true, verbatim: true });
}
import { isIP } from 'node:net';
import { HttpError } from './db.js';

const ALLOW_PRIVATE_MODEL_URL = process.env.ALLOW_PRIVATE_MODEL_URL === '1';
const SAFE_HOST_TTL_MS = 60 * 1000;
const safeHosts = new Map();

function normalizeAddress(address) {
  if (!address) return '';
  const value = address.toLowerCase();
  return value.startsWith('::ffff:') ? value.slice(7) : value;
}

export function isPrivateIp(address) {
  const value = normalizeAddress(address);
  if (!value) return true;
  if (value === '::1' || value === '::') return true;
  if (value.startsWith('fe80:') || value.startsWith('fc') || value.startsWith('fd')) return true;
  if (isIP(value) === 6) return value.startsWith('ff');
  const parts = value.split('.').map(Number);
  if (
    parts.length !== 4 ||
    parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)
  ) {
    return false;
  }
  const [first, second] = parts;
  return (
    first === 0 ||
    first === 10 ||
    first === 127 ||
    (first === 169 && second === 254) ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168) ||
    first >= 224
  );
}

function privateEndpointError() {
  return new HttpError(
    400,
    '模型接口地址不能指向本机或内网。如果使用本地模型，请在服务端设置 ALLOW_PRIVATE_MODEL_URL=1 后重启'
  );
}

export async function assertSafeModelEndpoint(baseUrl) {
  if (ALLOW_PRIVATE_MODEL_URL) return;
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new HttpError(400, '模型接口地址格式无效');
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
    throw privateEndpointError();
  }
  if (isIP(hostname)) {
    if (isPrivateIp(hostname)) throw privateEndpointError();
    return;
  }
  const cachedUntil = safeHosts.get(hostname);
  if (cachedUntil && cachedUntil > Date.now()) return;
  let addresses;
  try {
    addresses = await resolveHost(hostname);
  } catch {
    throw new HttpError(400, '模型接口地址无法解析，请检查地址和网络');
  }
  if (addresses === null) return;
  if (!addresses.length || addresses.some(({ address }) => isPrivateIp(address))) {
    throw privateEndpointError();
  }
  safeHosts.set(hostname, Date.now() + SAFE_HOST_TTL_MS);
}

export async function assertSafePublicUrl(urlString, label = '网页地址') {
  let url;
  try {
    url = new URL(urlString);
  } catch {
    throw new HttpError(400, `${label}格式无效`);
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new HttpError(400, `${label}仅支持不带账号信息的 HTTP(S) 地址`);
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
    throw new HttpError(400, `${label}不能指向本机或内网`);
  }
  if (isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new HttpError(400, `${label}不能指向本机或内网`);
    return url;
  }
  const cachedUntil = safeHosts.get(hostname);
  if (cachedUntil && cachedUntil > Date.now()) return url;
  let addresses;
  try {
    addresses = await resolveHost(hostname);
  } catch {
    throw new HttpError(400, `${label}无法解析，请检查地址和网络`);
  }
  if (addresses === null) return url;
  if (!addresses.length || addresses.some(({ address }) => isPrivateIp(address))) {
    throw new HttpError(400, `${label}不能指向本机或内网`);
  }
  safeHosts.set(hostname, Date.now() + SAFE_HOST_TTL_MS);
  return url;
}
