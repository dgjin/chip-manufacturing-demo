// Node 侧的语音合成：调用 edge-tts（微软神经音色），按内容 hash 缓存到 .data/narration。
import { execFile } from 'node:child_process';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const CACHE_DIR = path.resolve(process.cwd(), '.data', 'narration');

async function readCache(file) {
  try {
    return await readFile(file);
  } catch {
    return null;
  }
}

/**
 * 返回 { buffer, cached }。voice 必须是 edge-tts 的 voice id。
 * 语速固定 -5%：讲课比默认稍慢，长句更清楚。
 */
export async function synthesizeNarration({ text, voice, key }) {
  await mkdir(CACHE_DIR, { recursive: true });
  const target = path.join(CACHE_DIR, `${key}.mp3`);
  const cached = await readCache(target);
  if (cached) return { buffer: cached, cached: true };

  // 同一节可能被多次并发请求（页面预热 + 用户点击），临时文件名必须唯一
  const stamp = randomUUID();
  const textFile = path.join(CACHE_DIR, `${key}.${stamp}.txt`);
  const tempFile = path.join(CACHE_DIR, `${key}.${stamp}.mp3`);
  await writeFile(textFile, text, 'utf8');

  const run = () =>
    execFileAsync(
      'python3',
      [
        '-m',
        'edge_tts',
        '--voice',
        voice,
        '--rate=-5%',
        '--file',
        textFile,
        '--write-media',
        tempFile,
      ],
      { timeout: 240000, maxBuffer: 1024 * 1024 }
    );

  try {
    await run();
  } catch {
    await run(); // 网络抖动重试一次
  }

  await rename(tempFile, target);
  return { buffer: await readFile(target), cached: false };
}
