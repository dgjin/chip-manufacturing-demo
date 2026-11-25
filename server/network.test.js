import { describe, expect, it } from 'vitest';
import { assertSafeModelEndpoint, isPrivateIp } from './network.js';

describe('isPrivateIp', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.1.1',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    'fe80::1',
    'fd00::1',
    '::ffff:127.0.0.1',
  ])('treats %s as private', (address) => {
    expect(isPrivateIp(address)).toBe(true);
  });

  it.each(['8.8.8.8', '1.1.1.1', '2001:4860:4860::8888'])(
    'treats %s as public',
    (address) => {
      expect(isPrivateIp(address)).toBe(false);
    }
  );
});

describe('assertSafeModelEndpoint', () => {
  it('rejects loopback and localhost endpoints', async () => {
    await expect(assertSafeModelEndpoint('http://127.0.0.1:11434/v1')).rejects.toThrow();
    await expect(assertSafeModelEndpoint('http://localhost:11434/v1')).rejects.toThrow();
  });

  it('rejects private IP literals', async () => {
    await expect(assertSafeModelEndpoint('http://192.168.1.10/v1')).rejects.toThrow();
    await expect(assertSafeModelEndpoint('http://[fd00::1]/v1')).rejects.toThrow();
  });

  it('allows public IP literals without DNS', async () => {
    await expect(assertSafeModelEndpoint('https://8.8.8.8/v1')).resolves.toBeUndefined();
    await expect(
      assertSafeModelEndpoint('https://[2001:4860:4860::8888]/v1')
    ).resolves.toBeUndefined();
  });
});
