import { describe, expect, it } from 'vitest';
import { extractReadableText, fetchWebSource } from './webSource.js';

describe('web source', () => {
  it('extracts title and readable text without scripts/styles', () => {
    const { title, text } = extractReadableText(`
      <html><head><title>偏光片检验规范</title><style>.x{}</style></head>
      <body><script>alert('x')</script><h1>外观检验</h1><p>划伤长度不超过 5 mm。</p></body></html>
    `);
    expect(title).toBe('偏光片检验规范');
    expect(text).toContain('外观检验');
    expect(text).toContain('划伤长度不超过 5 mm');
    expect(text).not.toContain('alert');
    expect(text).not.toContain('.x{}');
  });

  it('rejects loopback and private URLs before fetching', async () => {
    await expect(fetchWebSource('http://127.0.0.1/secret')).rejects.toThrow();
    await expect(fetchWebSource('http://localhost/secret')).rejects.toThrow();
    await expect(fetchWebSource('file:///etc/passwd')).rejects.toThrow();
  });
});
