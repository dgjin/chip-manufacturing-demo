# 知序 Phase 0.6–4 可运行 MVP 实施报告

日期：2026-11-26
范围：按 `docs/implementation-plan.md` 完成内容块、视频渲染、先修/FSRS/提示、来源研究与学习者记忆、语音与效果对照。
结论：**MVP 可运行，构建与测试通过**；Manim、真实 3D 引擎、随机 A/B 学习实验和部分生产设施未达到生产级，详见第 4 节。

## 1. 分阶段完成情况

| 阶段 | 状态 | 已实现 | 证据 |
|---|---|---|---|
| Phase 0.6 内容块 | 完成 | `LessonBlock`（讲解/案例/练习/演示）、服务端归一化、学习页按块渲染；旧课程前端派生 | 69 项测试；`src/lib/lessonBlocks.test.ts` |
| Phase 1 视频渲染 | MVP 完成 | Puppeteer 逐帧 + ffmpeg H.264；内容哈希缓存、串行队列、登录保护、12 次/小时/IP；播放器“导出视频” | 实测 36 帧约 1.5 秒生成 21–30 KB MP4；API 返回 200、`video/mp4` |
| Phase 2 先修/FSRS/提示 | MVP 完成 | 章节先修、`/placement/:courseId` 放置测、FSRS 卡片（stability/difficulty/reps/lapses/state/scheduled_days）、测验 hint | FSRS 临时用户写入实测；放置测 6 节页面截图；62→69 项测试 |
| Phase 3 来源/学习者记忆 | 基础版完成 | 公开网页来源导入（SSRF/大小/类型拦截）、逐字引用与讲解段覆盖、`GET /api/learning/graph` 学习地图 | 网页解析/内网拦截测试；学习图真实数据聚合 8 门/37 节；引用覆盖进入学习页、草稿和评测 |
| Phase 4 语音/3D/效果 | 部分完成 | 浏览器 SpeechSynthesis 朗读、分层图 3D 剖面切换、放置测基线→课程首答效果对照 | 朗读组件、`threeD` 切换、效果 API 临时用户实测 33%→100% |
| 工程 | 完成 | 67 项 Vitest、CI、lint、构建、API 健康检查 | `npm test` / `npm run build` / lint / `/api/health` 全通过 |

## 2. 关键实现位置

- 内容块：`src/lib/lessonBlocks.ts`、`src/pages/LearnPage.tsx`、`server/ai.js`
- 视觉技能与风格：`src/lib/visualSkills.ts`、`src/components/learning/DemoSkillDiagram.tsx`、`LessonDemoGallery.tsx`
- 草稿门禁：`src/pages/DraftPage.tsx`（来源确认 + 视觉分镜确认）
- 视频渲染：`server/visualRender.js`、`server/index.js`（`/api/ai/visuals/render`）
- FSRS：`server/db.js`（`scheduleReview`、`getDueReviews`）、`src/pages/ReviewPage.tsx`
- 先修与放置测：`server/ai.js`（`prerequisites`）、`src/pages/PlacementPage.tsx`
- 来源导入：`server/webSource.js`、`server/network.js`
- 学习者图/效果：`server/db.js`（`getLearningGraph`、`getLearningEffect`）、`src/components/learning/LearningMap.tsx`、`LearningEffectCard.tsx`
- 语音：`src/components/learning/LessonNarrator.tsx`

## 3. 验证记录

- `npm test`：11 个测试文件、69 项通过。
- `npm run build`：Vite 构建通过。
- 改动文件 ESLint、服务端 `node --check`、`GET /api/health` 通过。
- FSRS：临时用户首答正确后写入 `stability=2.3065`、`difficulty=2.1181`、`state=1`、`due_at=+10min`。
- 视频：36 帧、约 1.5 秒、21–30 KB；走登录 API 渲染并取回 `video/mp4`。
- 学习图：真实用户数据聚合 8 门课程、37 节、1 节完成。
- 效果对照：临时用户放置测 2/6（33%）、课程首答 1/1（100%），前后变化 +67 个百分点。
- 放置测截图：`screenshots/placement.png`；风格预览：`screenshots/visual-styles.png`；视频抽帧：`screenshots/video-render-frame.png`。

## 4. 生产基线（2026-11-26 追加）

- **依赖安全**：`react-router-dom` 升级到 7.18.7；`npm audit --omit=dev --audit-level=high` 为 0 漏洞。devDependencies 仍有 Puppeteer 相关漏洞，CI 只对生产依赖设门禁。
- **启动配置**：`server/config.js` 校验端口、DB 名、生产环境必填项、HTTPS `WEB_ORIGIN`；`.env.example` 提供完整变量说明。生产缺少关键配置会 fail fast。
- **可观测性**：`server/logger.js` 输出 JSON 日志和 `X-Request-Id`；`/api/health` 只做 liveness，`/api/ready` 检查数据库，`/api/metrics` 需要 `METRICS_TOKEN`。
- **安全头/Cookie**：生产环境追加 HSTS、CORP 和 CSP；`Secure` Cookie 由 HTTPS/`COOKIE_SECURE` 控制。
- **优雅停机**：SIGTERM/SIGINT 停止接收请求、关闭连接池，10 秒兜底；生产模式实测 `shutdown_started`/`shutdown_complete`。
- **CI**：新增 `lint`、`lint:server`、`audit:prod`、`test`、`build` 五道门禁。
- **部署**：新增 `Dockerfile`、`docker-compose.prod.yml`、`.dockerignore`、`docs/production-deployment.md`，包含备份/恢复、健康检查、指标抓取和视频渲染可选项。
- **生产模式实测**：`NODE_ENV=production` 启动正常；`/api/health` 返回 HSTS/CSP/请求 ID；`/api/ready` 返回 ready；`/api/metrics` 无 token 时为 404；SIGTERM 正常退出。
- **容器实测**：`docker build` 成功；生产镜像连接外部 MySQL 后 `/api/health` 200、`/api/ready` ready，日志为 JSON + requestId。
- **版本化迁移**：`schema_migrations` 现有 version 1 基线和 version 2 `durable_job_heartbeat`；启动后实际新增 `heartbeat_at`，worker 心跳写入该列。
- **端到端冒烟**：`npm run e2e:smoke` 实测注册临时用户 → 入队视觉任务 → worker 完成 → 取回 17 KB `video/mp4` → 清理账号。
- **分布式限流**：生产默认 `RATE_LIMIT_BACKEND=mysql`，`consumeRateLimit` 实测 max=2 时前两次允许、第三次 429/`Retry-After: 60`；开发默认内存桶。
- **并发冒烟**：`npm run load:smoke` 20 并发 200 次 liveness p95 10ms、0 错误；`/api/ready` 100 次 p95 17ms、0 错误（本机单实例）。

## 5. 持久化 worker（2026-11-26 追加）

- API 生成/完善/视频任务改为写 `learning_generation_jobs`，独立 `server/worker.js` 用数据库租约认领。
- 任务支持 `attempts/max_attempts`、10 分钟租约、30 秒心跳、失败重试、取消请求、worker 停机重新入队、worker 类型过滤。
- 视觉任务实测：202 → worker 认领 → completed → 视频 200/`video/mp4`。
- 生成任务实测：3 节手冲咖啡课程由 worker 完成并返回。
- 生产 compose 增加 `worker` 和 `render-worker`（profile render）；详见 `docs/durable-workers.md`。
- 限制：worker 崩溃会从头重跑，不是从中间章节续跑；render-worker 镜像未完成构建验证；早期 ensureColumn 仍未全部收进迁移链；没有真实 A/B 和容量压测。

## 6. 明确未达到生产级的部分

1. **来源研究**：没有 STORM 式多视角搜索、多来源冲突分析和来源权威性自动判定；网页导入一次是一份来源，权威性由作者声明并确认。
2. **视频**：是 2D 步进图，不是 Remotion/Manim；已可交给独立 render-worker，但没有旁白音轨、字幕文件、对象存储/CDN 和分布式重试。Puppeteer 仍在 devDependencies，ffmpeg 与系统 Chrome 是环境依赖。
3. **3D**：是 CSS 透视/位移的剖面视图，不是 Three.js/Manim 真 3D；没有设备拆解或物理仿真。
4. **效果验证**：只有放置测前后对照，没有随机分组 A/B、对照班或延迟保持测试；不能据此宣称因果或长期学习效果。
5. **先修/放置测**：先修是线性章节顺序，不是完整主题 DAG；放置测每节固定抽第一题，没有难度自适应。
6. **生成任务**：已持久化到数据库并由 worker 续跑；但 worker 崩溃后会从任务开头重跑，不是从中间章节续跑；PDF 扫描件仍依赖 OCR。
7. **数据**：历史遗留的无来源技术课程可能仍在库中，学习页和评测会标记，不会自动删除；是否清理需作者决定。
8. **生产设施**：限流仍是单进程内存桶；数据库迁移仍以启动建表 + `ensureColumn` 为主；没有对象存储/CDN、E2E/压测和真实 A/B。

## 7. 运行

```bash
npm install
# 准备 MySQL（仓库含 docker-compose.yml）与 .env：DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD
npm run dev        # API 3002 + Web 5173
npm test
npm run build
```

视频导出还需要本机 `ffmpeg` 和 Chrome/Chromium；可用 `PUPPETEER_EXECUTABLE_PATH` 指定浏览器路径。
