import { describe, expect, it } from 'vitest';
import { adminEmailList, isAdminEmail } from './admin.js';

describe('admin emails', () => {
  it('falls back to the default owner account', () => {
    expect(adminEmailList('')).toEqual(['dgjin@qq.com']);
    expect(isAdminEmail('dgjin@qq.com', '')).toBe(true);
  });

  it('parses a comma separated list and ignores case', () => {
    expect(adminEmailList(' A@x.com , b@y.com ,,')).toEqual(['a@x.com', 'b@y.com']);
    expect(isAdminEmail('B@Y.com', 'a@x.com,b@y.com')).toBe(true);
  });

  it('rejects unknown or empty emails', () => {
    expect(isAdminEmail('c@z.com', 'a@x.com')).toBe(false);
    expect(isAdminEmail('', 'a@x.com')).toBe(false);
    expect(isAdminEmail(null, 'a@x.com')).toBe(false);
  });
});
