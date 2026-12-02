import { describe, expect, it } from 'vitest';
import { extractDocument } from './documents.js';

function file(name, mimetype, content) {
  return { originalname: name, mimetype, buffer: Buffer.from(content, 'utf8') };
}

describe('extractDocument', () => {
  it('reads plain text files', async () => {
    const result = await extractDocument(file('notes.txt', 'text/plain', '第一行\n\n第二行'));
    expect(result.text).toBe('第一行\n\n第二行');
    expect(result.name).toBe('notes.txt');
    expect(result.characterCount).toBe(result.text.length);
  });

  it('reads markdown and strips the BOM', async () => {
    const result = await extractDocument(
      file('lesson.md', 'text/markdown', '\uFEFF# 标题\n\n正文')
    );
    expect(result.text.startsWith('# 标题')).toBe(true);
  });

  it('accepts octet-stream for markdown from some browsers', async () => {
    const result = await extractDocument(
      file('lesson.md', 'application/octet-stream', '# 标题\n内容')
    );
    expect(result.characterCount).toBeGreaterThan(0);
  });

  it('rejects empty text files', async () => {
    await expect(extractDocument(file('empty.txt', 'text/plain', '   \n'))).rejects.toThrow();
  });

  it('rejects unsupported extensions', async () => {
    await expect(extractDocument(file('data.csv', 'text/csv', 'a,b'))).rejects.toThrow();
  });
});
