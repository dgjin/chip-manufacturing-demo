// 联网检索：技术/工艺类主题生成前，先找可引用的公开资料。
// 链路：维基百科正文 → 条目里的权威外链（政府/高校/行业组织）→ 抓正文。
// 只用 fetch，Node 与 Workers 都能跑；抓不到足够资料就报错，不让模型凭空写。
import { HttpError } from './errors.js';
import { fetchWebSource } from './webSource.js';

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36';

const WIKI_API = 'https://zh.wikipedia.org/w/api.php';

// 内容农场与问答社区：可以搜到，但不作为权威来源
const BLOCKED_HOSTS = [
  'zhihu.com',
  'baike.baidu.com',
  'zhidao.baidu.com',
  'wenku.baidu.com',
  'jingyan.baidu.com',
  'csdn.net',
  'cnblogs.com',
  'jianshu.com',
  'sohu.com',
  '163.com',
  'sina.com.cn',
  'weixin.qq.com',
  'baijiahao.baidu.com',
  'douban.com',
  'bilibili.com',
  '51cto.com',
  '52pojie.cn',
  'toutiao.com',
  'xiaohongshu.com',
  'developer.aliyun.com',
  'cloud.tencent.com',
];

const AUTHORITY = [
  { pattern: /(^|\.)gov\.cn$/, score: 4 },
  { pattern: /(^|\.)ac\.cn$/, score: 3 },
  { pattern: /(^|\.)edu\.cn$/, score: 3 },
  { pattern: /(^|\.)org$/, score: 2 },
  { pattern: /(^|\.)org\.cn$/, score: 2 },
];

export function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return '';
  }
}

export function isBlockedHost(host) {
  return BLOCKED_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`));
}

export function authorityOf(host) {
  return AUTHORITY.find((item) => item.pattern.test(host))?.score ?? 1;
}

// 主题里的中文双字词，用来判断抓到的页面是否真的在讲这件事
export function topicTokens(topic) {
  const clean = String(topic || '').replace(/[\s，。、；：？！“”‘’（）()·—\-/]+/g, '');
  const tokens = new Set();
  for (let index = 0; index < clean.length - 1; index += 1) {
    tokens.add(clean.slice(index, index + 2));
  }
  return [...tokens].slice(0, 40);
}

export function isRelevant(text, topic) {
  const tokens = topicTokens(topic);
  if (!tokens.length) return true;
  const hits = tokens.filter((token) => text.includes(token)).length;
  return hits >= Math.min(2, tokens.length);
}

// 百科条目名往往比用户输入短：去掉「的××」「工艺/设备/技术」这类尾巴再搜
export function topicVariants(topic) {
  const cleaned = String(topic || '')
    .replace(/[（(][^）)]*[)）]/g, '')
    .trim();
  const suffixes = [
    '的基本组成',
    '的基本原理',
    '的核心工艺',
    '的工艺流程',
    '的原理',
    '设备',
    '工艺',
    '技术',
    '机',
  ];
  const variants = [cleaned, cleaned.split(/[的与和：:，,]/)[0]];
  // 反复去尾巴：离子注入机的基本组成 → 离子注入机 → 离子注入
  for (const base of [...variants]) {
    let current = base;
    for (let round = 0; round < 3; round += 1) {
      const suffix = suffixes.find(
        (item) => current.endsWith(item) && current.length > item.length + 1
      );
      if (!suffix) break;
      current = current.slice(0, -suffix.length);
      variants.push(current);
    }
  }
  return [...new Set(variants.filter((item) => item.length >= 2))];
}

async function fetchText(url, options) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs);
    try {
      const response = await options.fetchImpl(url, {
        signal: controller.signal,
        headers: { 'User-Agent': options.userAgent, 'Accept-Language': 'zh-CN,zh;q=0.9' },
      });
      if (response.status === 429 && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        continue;
      }
      if (!response.ok) return '';
      return await response.text();
    } catch {
      return '';
    } finally {
      clearTimeout(timer);
    }
  }
  return '';
}

function query(params) {
  // variant=zh-cn：不指定时中文维基会返回繁体正文，主题词匹配会失效
  return `${WIKI_API}?${new URLSearchParams({ format: 'json', utf8: '1', variant: 'zh-cn', ...params })}`;
}

export async function searchWikipedia(topic, options) {
  const titles = [];
  for (const variant of topicVariants(topic)) {
    const raw = await fetchText(
      query({ action: 'query', list: 'search', srsearch: variant, srlimit: '5' }),
      options
    );
    if (!raw) continue;
    try {
      for (const item of JSON.parse(raw).query?.search || []) {
        if (!titles.includes(item.title)) titles.push(item.title);
      }
    } catch {
      continue;
    }
    if (titles.length >= 3) break;
  }

  const pages = [];
  for (const title of titles.slice(0, 3)) {
    const body = await fetchText(
      query({ action: 'query', prop: 'extracts', explaintext: '1', redirects: '1', titles: title }),
      options
    );
    if (!body) continue;
    try {
      const page = Object.values(JSON.parse(body).query?.pages || {})[0];
      const text = String(page?.extract || '').trim();
      if (text.length < 400 || !isRelevant(text, topic)) continue;
      pages.push({
        title: `维基百科 · ${page.title || title}`,
        url: `https://zh.wikipedia.org/wiki/${encodeURIComponent(page.title || title)}`,
        text,
        host: 'zh.wikipedia.org',
        authority: 4,
      });
    } catch {
      continue;
    }
  }
  return pages;
}

export async function externalLinksOf(page, options) {
  const title = page.title.replace(/^维基百科 · /, '');
  const body = await fetchText(
    query({ action: 'query', prop: 'extlinks', ellimit: '30', titles: title }),
    options
  );
  if (!body) return [];
  try {
    const data = Object.values(JSON.parse(body).query?.pages || {})[0];
    return (data?.extlinks || [])
      .map((item) => String(item['*'] || ''))
      .filter((url) => url.startsWith('http'))
      .map((url) => ({ url, host: hostOf(url) }))
      .filter((item) => item.host && !isBlockedHost(item.host) && authorityOf(item.host) >= 2)
      .slice(0, 4);
  } catch {
    return [];
  }
}

export function buildResearchDocument(topic, pages) {
  const text = pages
    .map(
      (page, index) =>
        `【来源 ${index + 1}】${page.title}\n${page.url}\n${page.text.slice(0, 12000)}`
    )
    .join('\n\n')
    .slice(0, 48000);
  const hosts = [...new Set(pages.map((page) => page.host))].slice(0, 4);
  return {
    name: `联网检索：${topic}`.slice(0, 120),
    text,
    type: '网络公开资料',
    publisher: hosts.join('、').slice(0, 120),
    publishedAt: new Date().toISOString().slice(0, 10),
  };
}

export async function collectResearch(topic, overrides = {}) {
  const log = overrides.log || (() => {});
  const options = {
    // 不能把全局 fetch 直接挂在对象上调用：Workers 会报 Illegal invocation
    fetchImpl: overrides.fetchImpl || ((input, init) => fetch(input, init)),
    pageFetcher: overrides.pageFetcher || fetchWebSource,
    userAgent: overrides.userAgent || USER_AGENT,
    timeoutMs: overrides.timeoutMs || 12000,
  };

  const pages = await searchWikipedia(topic, options);
  log('wiki', pages.length);

  // 百科正文之后，再抓条目给出的权威外链（政府、高校、行业组织）
  if (pages[0]) {
    for (const link of await externalLinksOf(pages[0], options)) {
      if (pages.length >= 4) break;
      try {
        const page = await options.pageFetcher(link.url);
        const text = String(page?.text || '').trim();
        if (text.length < 600 || !isRelevant(text, topic)) continue;
        pages.push({
          title: page.name || link.host,
          url: link.url,
          text,
          host: link.host,
          authority: authorityOf(link.host),
        });
      } catch (error) {
        log('skip', link.url, error.message);
      }
    }
  }

  const totalChars = pages.reduce((sum, page) => sum + page.text.length, 0);
  log('pages', pages.length, 'chars', totalChars);
  if (!pages.length || totalChars < 1200) {
    throw new HttpError(
      422,
      '没有检索到足够的公开资料，为避免编造参数与结论，这次没有生成；请上传规范、手册或教材后再试'
    );
  }

  return {
    sourceDocument: buildResearchDocument(topic, pages),
    sources: pages.map((page) => ({
      title: page.title,
      url: page.url,
      characters: page.text.length,
    })),
    characters: totalChars,
  };
}
