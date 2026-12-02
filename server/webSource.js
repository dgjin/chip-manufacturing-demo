import { HttpError } from './errors.js';
import { assertSafePublicUrl } from './network.js';

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_TEXT = 50000;

export function extractReadableText(html) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? titleMatch[1]
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 200)
    : '';
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { title, text };
}

async function readLimited(response) {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel().catch(() => {});
      throw new HttpError(400, '网页超过 2 MB，请改用 PDF/Word 或更短的页面');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString('utf8');
}

export async function fetchWebSource(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim() || rawUrl.length > 2000) {
    throw new HttpError(400, '请输入有效的网页地址');
  }
  let url = await assertSafePublicUrl(rawUrl.trim(), '网页地址');
  for (let redirect = 0; redirect < 4; redirect += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let response;
    try {
      response = await fetch(url, {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'ZhixuLearningBot/1.0 (source verification)',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
        },
      });
    } catch (error) {
      throw new HttpError(
        400,
        `网页抓取失败：${error.name === 'AbortError' ? '超时' : '网络不可达'}`
      );
    } finally {
      clearTimeout(timer);
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) throw new HttpError(400, '网页跳转地址缺失');
      url = await assertSafePublicUrl(new URL(location, url).toString(), '跳转地址');
      continue;
    }
    if (!response.ok) {
      throw new HttpError(400, `网页返回 ${response.status}，请换一个公开资料地址`);
    }
    const contentType = response.headers.get('content-type') || '';
    if (!/text\/html|application\/xhtml\+xml|text\/plain/i.test(contentType)) {
      throw new HttpError(400, '该地址不是 HTML/纯文本页面；PDF 或 Word 请用上传功能');
    }
    const html = await readLimited(response);
    const { title, text } = extractReadableText(html);
    if (!text) throw new HttpError(400, '页面没有可读取的正文');
    if (text.length > MAX_TEXT) {
      throw new HttpError(400, '页面正文超过 50,000 字符，请改用 PDF/Word 或更短的页面');
    }
    return {
      name: title || url.hostname,
      text,
      characterCount: text.length,
      url: url.toString(),
    };
  }
  throw new HttpError(400, '网页跳转次数过多');
}
