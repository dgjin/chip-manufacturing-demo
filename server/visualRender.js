import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const RENDER_DIR = path.join(process.cwd(), '.data', 'visuals');
const FPS = 8;
const FRAMES_PER_STEP = 12;

const skillLabels = {
  flow: '流程线',
  timeline: '时间轴',
  layers: '分层结构',
  cycle: '循环图',
  'cause-effect': '因果链',
  compare: '对比矩阵',
  hierarchy: '分类树',
  wave: '波形/光路',
  anatomy: '结构剖面',
};
const styleLabels = {
  'technical-line': '工程线稿',
  whiteboard: '白板讲解',
  cutaway: '剖面/等距',
  storyboard: '故事板',
};

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function clean(value, limit) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

export function normalizeRenderDemo(demo) {
  if (!demo || typeof demo !== 'object' || Array.isArray(demo)) {
    throw Object.assign(new Error('演示数据无效'), { status: 400 });
  }
  const steps = (Array.isArray(demo.steps) ? demo.steps : [])
    .slice(0, 6)
    .filter((step) => step && typeof step === 'object')
    .map((step) => ({
      title: clean(step.title, 30) || '步骤',
      detail: clean(step.detail, 120),
      value: clean(step.value, 24),
    }));
  if (!steps.length) throw Object.assign(new Error('演示至少需要一步'), { status: 400 });
  const skill = Object.hasOwn(skillLabels, demo.skill) ? demo.skill : 'flow';
  const style = Object.hasOwn(styleLabels, demo.style) ? demo.style : 'technical-line';
  return {
    kind: demo.kind === 'process' ? 'process' : 'principle',
    skill,
    style,
    title: clean(demo.title, 60) || '知识点演示',
    caption: clean(demo.caption, 140),
    steps,
  };
}

export function visualCacheKey(demo) {
  return createHash('sha256')
    .update(JSON.stringify(normalizeRenderDemo(demo)))
    .digest('hex');
}

const palettes = {
  'technical-line': {
    bg: '#080d18',
    panel: '#0d1728',
    text: '#e2e8f0',
    muted: '#94a3b8',
    accent: '#22d3ee',
    line: '#334155',
  },
  whiteboard: {
    bg: '#f7f1e3',
    panel: '#fffdf7',
    text: '#27272a',
    muted: '#71717a',
    accent: '#b45309',
    line: '#d6c9ae',
  },
  cutaway: {
    bg: '#09131d',
    panel: '#10202e',
    text: '#e2e8f0',
    muted: '#94a3b8',
    accent: '#fb923c',
    line: '#334155',
  },
  storyboard: {
    bg: '#fbfaf7',
    panel: '#ffffff',
    text: '#27272a',
    muted: '#71717a',
    accent: '#7c3aed',
    line: '#e4e4e7',
  },
};

export function buildVisualHtml(input) {
  const demo = normalizeRenderDemo(input);
  const palette = palettes[demo.style];
  const layers = demo.skill === 'layers' || demo.skill === 'anatomy';
  const nodes = demo.steps
    .map(
      (step, index) => `
        <button class="node" data-node data-detail="${escapeHtml(step.detail)}" data-index="${index}">
          <span class="num">${String(index + 1).padStart(2, '0')}</span>
          <span class="node-title">${escapeHtml(step.title)}</span>
          ${step.value ? `<span class="node-value">${escapeHtml(step.value)}</span>` : ''}
        </button>`
    )
    .join('');
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body { margin: 0; width: 960px; height: 540px; overflow: hidden; background: ${palette.bg}; color: ${palette.text}; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif; }
  .frame { position: relative; width: 960px; height: 540px; padding: 40px 44px; display: flex; flex-direction: column; }
  .grid { position: absolute; inset: 0; background-image: linear-gradient(${palette.line} 1px, transparent 1px), linear-gradient(90deg, ${palette.line} 1px, transparent 1px); background-size: 40px 40px; opacity: .18; }
  .top { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 18px; }
  .eyebrow { display: flex; align-items: center; gap: 10px; color: ${palette.accent}; font-size: 12px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; }
  .badge { border: 1px solid ${palette.line}; border-radius: 999px; padding: 5px 10px; color: ${palette.muted}; font-size: 11px; letter-spacing: .04em; }
  h1 { position: relative; margin: 14px 0 0; font-size: 34px; line-height: 1.2; letter-spacing: -.03em; }
  .caption { position: relative; margin: 8px 0 0; max-width: 820px; color: ${palette.muted}; font-size: 14px; line-height: 1.6; }
  .nodes { position: relative; flex: 1; display: flex; ${layers ? 'flex-direction: column; justify-content: center; gap: 8px; max-width: 620px;' : 'align-items: center; justify-content: center; gap: 10px;'} }
  .node { ${layers ? 'width: 100%;' : 'width: 150px;'} min-height: ${layers ? '58px' : '116px'}; border: 1px solid ${palette.line}; border-radius: 14px; background: ${palette.panel}; color: ${palette.muted}; padding: 12px 14px; text-align: left; transition: none; }
  .node.active { border-color: ${palette.accent}; color: ${palette.text}; box-shadow: 0 0 0 1px ${palette.accent}, 0 0 28px ${palette.accent}33; }
  .num { display: block; color: ${palette.muted}; font: 600 10px ui-monospace, monospace; margin-bottom: 6px; }
  .node-title { display: block; color: inherit; font-size: ${layers ? '15px' : '14px'}; font-weight: 700; line-height: 1.35; }
  .node-value { display: block; margin-top: 7px; color: ${palette.accent}; font: 500 11px ui-monospace, monospace; }
  .detail { position: relative; margin-top: 18px; padding: 13px 16px; border-left: 2px solid ${palette.accent}; color: ${palette.muted}; font-size: 14px; line-height: 1.6; min-height: 48px; }
  .bar { position: relative; height: 2px; margin-top: 16px; background: ${palette.line}; }
  .bar > span { display: block; height: 100%; width: 0; background: ${palette.accent}; }
</style></head>
<body><div class="frame"><div class="grid"></div>
  <div class="top"><div class="eyebrow">${demo.kind === 'process' ? '生产过程' : '原理演示'} · ${escapeHtml(skillLabels[demo.skill])}</div><div class="badge">${escapeHtml(styleLabels[demo.style])}</div></div>
  <h1>${escapeHtml(demo.title)}</h1>
  ${demo.caption ? `<p class="caption">${escapeHtml(demo.caption)}</p>` : ''}
  <div class="nodes">${nodes}</div>
  <div class="detail" id="detail"></div>
  <div class="bar"><span id="progress"></span></div>
</div>
<script>
  const nodes = Array.from(document.querySelectorAll('[data-node]'));
  const detail = document.getElementById('detail');
  const progress = document.getElementById('progress');
  const total = nodes.length * ${FRAMES_PER_STEP};
  window.__setFrame = (frame) => {
    const active = Math.min(nodes.length - 1, Math.floor(frame / ${FRAMES_PER_STEP}));
    nodes.forEach((node, index) => node.classList.toggle('active', index === active));
    detail.textContent = nodes[active].dataset.detail || '';
    progress.style.width = ((frame + 1) / total * 100) + '%';
  };
  window.__setFrame(0);
</script></body></html>`;
}

let renderChain = Promise.resolve();
function enqueue(task) {
  const run = renderChain.then(task, task);
  renderChain = run.catch(() => {});
  return run;
}

export async function renderVisual(demo) {
  const normalized = normalizeRenderDemo(demo);
  const key = visualCacheKey(normalized);
  const fileName = `${key}.mp4`;
  const output = path.join(RENDER_DIR, fileName);
  try {
    await stat(output);
    return { fileName, url: `/api/ai/visuals/assets/${fileName}`, cached: true };
  } catch {
    // render below
  }
  return enqueue(async () => {
    try {
      await stat(output);
      return { fileName, url: `/api/ai/visuals/assets/${fileName}`, cached: true };
    } catch {
      // continue
    }
    await mkdir(RENDER_DIR, { recursive: true });
    const tempDir = path.join(RENDER_DIR, `tmp-${key}-${Date.now()}`);
    await mkdir(tempDir, { recursive: true });
    const started = Date.now();
    let browser;
    try {
      const puppeteer = (await import('puppeteer')).default;
      let executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
      if (!executablePath) {
        const candidates = [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/usr/bin/google-chrome',
          '/usr/bin/chromium',
          '/usr/bin/chromium-browser',
        ];
        for (const candidate of candidates) {
          try {
            await stat(candidate);
            executablePath = candidate;
            break;
          } catch {
            // keep looking
          }
        }
      }
      browser = await puppeteer.launch({
        headless: 'new',
        ...(executablePath ? { executablePath } : {}),
        args: ['--no-sandbox', '--disable-dev-shm-usage'],
      });
      const page = await browser.newPage();
      await page.setViewport({ width: 960, height: 540, deviceScaleFactor: 1 });
      await page.setContent(buildVisualHtml(normalized), { waitUntil: 'domcontentloaded' });
      const frameCount = normalized.steps.length * FRAMES_PER_STEP;
      for (let frame = 0; frame < frameCount; frame += 1) {
        await page.evaluate((index) => globalThis.__setFrame(index), frame);
        await page.screenshot({
          path: path.join(tempDir, `frame-${String(frame).padStart(3, '0')}.png`),
          type: 'png',
        });
      }
      await browser.close();
      browser = null;
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-framerate',
          String(FPS),
          '-start_number',
          '0',
          '-i',
          path.join(tempDir, 'frame-%03d.png'),
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          output,
        ],
        { timeout: 90000 }
      );
      return {
        fileName,
        url: `/api/ai/visuals/assets/${fileName}`,
        cached: false,
        durationMs: Date.now() - started,
        frames: frameCount,
      };
    } catch (error) {
      throw Object.assign(new Error(`视频渲染失败：${error.message}`), { status: 502 });
    } finally {
      if (browser) await browser.close().catch(() => {});
      await rm(tempDir, { recursive: true, force: true }).catch(() => {});
    }
  });
}

export function visualAssetPath(name) {
  if (!/^[a-f0-9]{64}\.mp4$/.test(name)) return null;
  return path.join(RENDER_DIR, name);
}
