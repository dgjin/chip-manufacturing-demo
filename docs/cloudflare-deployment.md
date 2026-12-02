# 知序在 Cloudflare 上的部署（Workers + D1 + Queues）

线上地址：<https://zhixu-learn.ccfer-dgjin-73e.workers.dev>

## 架构

| 层 | 原来（本地） | 现在（Cloudflare） |
| --- | --- | --- |
| 前端 | Vite 产物由 Express 托管 | Workers Assets（`dist/`，SPA 回退、`/api/*` 先过 Worker） |
| API | Express（`server/index.js`） | Hono（`worker/src/index.js`），同路径、同返回结构 |
| 数据库 | MySQL（mysql2） | D1（`worker/src/store.js`，41 个导出函数） |
| 生成任务 | 常驻 worker 轮询 `SELECT … FOR UPDATE SKIP LOCKED` | Queues：API 入队 → 消费者认领 → 失败自动重投 |
| 模型密钥 | 加密存 MySQL，密钥在 `.data/model-config.key` | 加密存 D1，密钥来自 Worker secret `AI_CONFIG_SECRET`（**每个用户仍自己填 key**） |

## 一次性配置

```bash
npx wrangler d1 create zhixu_learning          # 已创建，id 写在 wrangler.jsonc
npx wrangler d1 execute zhixu_learning --remote --file=worker/migrations/0001_init.sql
npx wrangler queues create zhixu-jobs          # 已创建
npx wrangler secret put AI_CONFIG_SECRET       # 用 .dev.vars 里的值（≥16 字符）
```

`AI_CONFIG_SECRET` 只用来加密用户填的 API Key，不是模型密钥本身；换掉它等于让所有人已保存的 key 失效。

## 日常部署

```bash
npm run build          # 产出 dist/
npx wrangler deploy    # 上传 Worker + 静态资源
```

本地跑 Worker（本地 D1、本地 Queue，不影响线上数据）：

```bash
npx wrangler dev       # http://localhost:8787，需要 .dev.vars 里的 AI_CONFIG_SECRET
```

原来的 `npm run dev`（Express + MySQL）仍然可用，两边数据互不影响。

## 数据迁移

```bash
node scripts/migrate-to-d1.mjs            # 写到本地 D1
node scripts/migrate-to-d1.mjs --remote   # 写到线上 D1
```

脚本做三件事：按依赖顺序导出用户/会话/课程/章节/进度/笔记/作答/复习/事件/在跑任务；把 JSON 列序列化成 TEXT；用 `AI_CONFIG_SECRET` 把模型密钥**重新加密**（旧密文用的是本地 `.data/model-config.key`，直接搬过去解不开）。

生成的 SQL 落在 `worker/seed/data.sql`（含密码哈希与加密后的 key，已在 `.gitignore` 里）。

## 已验证的功能

- 注册 / 登录 / 登出 / 会话校验（scrypt + cookie，与旧实现同算法）
- 课程库、章节、进度、笔记、收藏、分享、删除
- 测验作答 + FSRS 复习排期 + 复习队列
- 学习图谱、统计、效果对比、事件记录
- 每用户配置模型（加密存储）、测试连接
- 课程生成：入队 → 消费 → 逐节推进进度 → 保存；失败自动重投（实测：第一次因内容深度校验失败，第二次成功，3/3 节落库）
- 静态站点 + SPA 路由回退

## 已知差异（Cloudflare 上缺的）

1. **视频渲染**：`/api/ai/visuals/*` 返回 503。原来靠 Puppeteer + ffmpeg，Workers 没有这两个运行时。
2. **上传 Word/PDF 解析**：`/api/ai/documents/extract` 返回 503。网页链接导入（`fetch-url`）仍可用。
3. **SSRF 校验弱化**：Workers 没有 `node:dns`，域名解析校验退化为静态检查（localhost / 私有 IP 字面量）；模型接口必须是公网 HTTPS。
4. **Queues 属于付费能力**：当前账号可用；若换到免费账号，生成任务需要改回 Durable Object 闹钟方案。

## 排错记录

- `redirect: 'error'` 在 Workers 上默认不可用，报 `Invalid redirect value`，需要在 `wrangler.jsonc` 打开 `fetch_redirect_error` 兼容标志——这正是最开始“无法连接模型服务”的真正原因。
- 队列消费者原来用 `claimNextJob` 取“最老的任务”，与消息里的 jobId 可能不一致；已改成按 jobId 原子认领（`UPDATE … WHERE id=? AND status='queued' RETURNING *`）。
- `tsc -b` 在装完 wrangler 后对 `window.setTimeout` 返回类型判定变化，`LearningContext` 的定时器 Map 改用 `ReturnType<typeof setTimeout>`。

## 语音播报

两套运行时用的是不同的合成方式：

| 环境 | 合成方式 | 音色 | 首次延迟 |
| --- | --- | --- | --- |
| 本地（Express） | `python3 -m edge_tts` 实时合成，缓存在 `.data/narration/` | 微软神经音色（晓晓／晓伊／云希／云扬） | 约 40 秒／10 分钟课程，之后 13ms |
| Cloudflare | 预生成的 mp3 作为静态资源随 Worker 发布 | 同上（`zh-CN-XiaoxiaoNeural` 等） | 直接读取，4MB 约 4 秒 |

部署体积：静态资源 534MB（前端 2MB + 语音 530MB），`wrangler deploy` 约 2 分 50 秒；Workers 对资源总量没有硬上限（单文件 25MiB、每版本 10 万文件），但每次部署都会重传，介意的话可以只保留 2 个音色。

线上为什么不用 Workers AI：MeloTTS 已于 2026-11-20 下线，替代的 `@cf/deepgram/aura-2-en` 只支持英文，第三方 `inworld/tts-1.5-mini` 需要 AI Gateway 统一计费额度。当前账号没有 R2/KV 写权限（wrangler token 缺 scope），所以走「离线生成 + 静态资源」这条最稳的路。

### 给课程生成语音

```bash
# 全部课程、默认音色（温暖女声）；已存在的音频会跳过，失败会自动重试 3 次
node scripts/generate-narration-assets.mjs --voices=warm

# 只补某一门课
node scripts/generate-narration-assets.mjs --course=course-xinmei-optical-film-process --voices=warm

npm run build && npx wrangler deploy
```

脚本结尾会列出失败的章节，重跑同一条命令即可补齐。

音色策略：四个音色（`warm` 晓晓 / `lively` 晓伊 / `sunny` 云希 / `news` 云扬）已为全部 53 节生成，共 212 个文件、约 530MB。新增课程或章节后，重新跑一次 `--voices=warm,lively,sunny,news` 补齐即可；没补的音色，Worker 会退回温暖女声并在响应头 `X-Narration-Fallback: 1` 标注，播放器显示「该音色还没生成，已用温暖女声播放」。

- 文件名由「课程 + 章节 + 音色 + 内容 hash」决定，章节被重写后旧音频自动失效，前端会退回浏览器语音，重新跑一次脚本即可。
- 音频放在 `public/narration/`，已加入 `.gitignore`（36MB 级二进制），部署前必须在本地生成。
- 没有预生成音频的章节，`/api/ai/narration-audio` 返回 503，前端自动改用浏览器朗读并在播放器里注明。

### 口播稿怎么来的

`server/narration.js` 把章节转成口播稿：标题 → 导引 → 各段正文 → 案例 → 要点；同时做缩写逐字母化（PVA → P V A）、符号口语化（℃ → 摄氏度、μm → 微米）、多音字修正（重新 → 崇新）。这些规则有 7 项单元测试，改文案前先跑 `npx vitest run server/narration.test.js`。
