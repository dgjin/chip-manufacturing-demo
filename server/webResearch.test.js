import { describe, expect, it } from 'vitest';
import {
  authorityOf,
  buildResearchDocument,
  collectResearch,
  hostOf,
  isBlockedHost,
  isRelevant,
  topicTokens,
  topicVariants,
} from './webResearch.js';

describe('topic normalisation', () => {
  it('shortens encyclopedia-style titles', () => {
    expect(topicVariants('离子注入机的基本组成')).toContain('离子注入机');
    expect(topicVariants('离子注入机的基本组成')).toContain('离子注入');
    expect(topicVariants('偏光片的工艺流程')).toContain('偏光片');
  });

  it('drops parentheses and dedupes', () => {
    expect(topicVariants('离子注入（半导体工艺）')).toEqual(['离子注入']);
  });

  it('keeps short topics intact', () => {
    expect(topicVariants('咖啡')).toEqual(['咖啡']);
  });
});

describe('hosts and authority', () => {
  it('ranks official domains above generic pages', () => {
    expect(authorityOf('www.miit.gov.cn')).toBe(4);
    expect(authorityOf('www.tsinghua.edu.cn')).toBe(3);
    expect(authorityOf('some-blog.example.com')).toBe(1);
  });

  it('blocks known content farms only on their own domain', () => {
    expect(isBlockedHost('www.zhihu.com')).toBe(true);
    expect(isBlockedHost('zhuanlan.zhihu.com')).toBe(true);
    expect(isBlockedHost('www.zhihu.com.evil.example')).toBe(false);
    expect(isBlockedHost('www.miit.gov.cn')).toBe(false);
  });

  it('extracts host names safely', () => {
    expect(hostOf('https://zh.wikipedia.org/wiki/x')).toBe('zh.wikipedia.org');
    expect(hostOf('not a url')).toBe('');
  });
});

describe('relevance', () => {
  it('builds bigram tokens from the topic', () => {
    expect(topicTokens('离子注入机')).toContain('离子');
    expect(topicTokens('离子注入机')).toContain('注入');
  });

  it('rejects pages that never mention the topic', () => {
    expect(isRelevant('咖啡的水温与萃取时间', '离子注入机')).toBe(false);
    expect(isRelevant('离子注入机由离子源、质量分析、加速与靶室组成', '离子注入机')).toBe(true);
  });
});

describe('research document', () => {
  it('labels sources and keeps provenance', () => {
    const document = buildResearchDocument('离子注入机', [
      {
        title: '维基百科 · 离子注入',
        url: 'https://zh.wikipedia.org/wiki/离子注入',
        text: '离子注入是一种低温工艺。',
        host: 'zh.wikipedia.org',
      },
    ]);
    expect(document.type).toBe('网络公开资料');
    expect(document.name).toContain('联网检索');
    expect(document.text).toContain('【来源 1】');
    expect(document.publisher).toContain('zh.wikipedia.org');
    expect(document.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('collectResearch', () => {
  const longText = `${'离子注入机由离子源、质量分析、加速、扫描与靶室组成。'.repeat(60)}`;

  function makeFetch({ withWiki = true } = {}) {
    return async (url) => {
      const target = String(url);
      if (target.includes('list=search')) {
        return new Response(
          JSON.stringify({ query: { search: withWiki ? [{ title: '离子注入' }] : [] } }),
          { status: 200 }
        );
      }
      if (target.includes('prop=extracts')) {
        return new Response(
          JSON.stringify({
            query: { pages: { 1: { title: '离子注入', extract: longText } } },
          }),
          { status: 200 }
        );
      }
      if (target.includes('prop=extlinks')) {
        return new Response(JSON.stringify({ query: { pages: { 1: { extlinks: [] } } } }), {
          status: 200,
        });
      }
      return new Response('', { status: 404 });
    };
  }

  it('builds a source document from encyclopedia text', async () => {
    const result = await collectResearch('离子注入机的基本组成', { fetchImpl: makeFetch() });
    expect(result.sourceDocument.type).toBe('网络公开资料');
    expect(result.characters).toBeGreaterThan(1200);
    expect(result.sources[0].title).toContain('维基百科');
  });

  it('refuses to continue when nothing usable was found', async () => {
    await expect(
      collectResearch('离子注入机的基本组成', { fetchImpl: makeFetch({ withWiki: false }) })
    ).rejects.toThrow(/没有检索到足够的公开资料/);
  });
});
