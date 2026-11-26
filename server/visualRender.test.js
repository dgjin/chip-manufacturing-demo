import { describe, expect, it } from 'vitest';
import {
  buildVisualHtml,
  normalizeRenderDemo,
  visualAssetPath,
  visualCacheKey,
} from './visualRender.js';

const demo = {
  kind: 'process',
  skill: 'flow',
  style: 'technical-line',
  title: '测试流程',
  caption: '说明',
  steps: [
    { title: '放卷', detail: '进入前处理', value: '25℃' },
    { title: '染色', detail: '碘液吸附', value: '30 s' },
  ],
};

describe('visual renderer', () => {
  it('normalizes and caches by stable content', () => {
    const normalized = normalizeRenderDemo(demo);
    expect(normalized.steps).toHaveLength(2);
    expect(visualCacheKey(demo)).toBe(visualCacheKey({ ...demo }));
    expect(visualCacheKey({ ...demo, title: '另一个标题' })).not.toBe(visualCacheKey(demo));
  });

  it('falls back to valid skill/style and rejects empty steps', () => {
    const normalized = normalizeRenderDemo({ ...demo, skill: 'unknown', style: 'unknown' });
    expect(normalized.skill).toBe('flow');
    expect(normalized.style).toBe('technical-line');
    expect(() => normalizeRenderDemo({ ...demo, steps: [] })).toThrow();
  });

  it('escapes content and rejects path traversal', () => {
    const html = buildVisualHtml({
      ...demo,
      title: '<img src=x onerror=alert(1)>',
      steps: [{ title: '<script>alert(1)</script>', detail: '说明' }],
    });
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;img');
    expect(visualAssetPath('../secret.mp4')).toBeNull();
  });
});
