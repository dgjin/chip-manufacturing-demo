# 知序：图文与动画教学实施计划（Phase 0–4）

## 目标

把“生成文字课程”升级为“生成可学习的内容块”：每节课有讲解、图、分段动画、案例/练习和检查题；视觉风格根据内容类型自动选择，作者能在最终确认前看到视觉分镜。学习路径、来源研究和渲染管线分阶段推进，不一次性重写。

## 现状

- React + Vite + TypeScript + Express + MySQL。
- 已有 9 种演示技能（flow / timeline / layers / cycle / cause-effect / compare / hierarchy / wave / anatomy），播放器支持分段播放。
- 已有严格来源模式、逐字引用、学习目标、多题测验、Leitner 复习、草稿多轮完善、版本历史。
- 还没有：视觉分镜字段、风格维度、动画渲染 worker、主题先修图、掌握度模型、来源研究阶段。

## Phase 0：视觉分镜与三种风格（本次推进）

### 0.1 数据契约

- `LessonDemo` 增加：
  - `style`: `technical-line | whiteboard | cutaway | storyboard`
  - `visualBrief`: `{ concept, mustShow[], mustNotShow[], altText }`
- `style` 由模型按内容选择；服务端校验，非法值按 `skill/kind/关键词` 回退；旧数据由前端回退。
- `visualBrief` 缺失时由服务端用标题、说明、步骤生成，不因分镜字段缺失而让整节课失败。

### 0.2 生成提示

- 每个演示除 `skill` 外必须给 `style`：
  - 工序/流程 → `technical-line`
  - 膜层/结构/剖面 → `cutaway`
  - 原理/因果/概念 → `whiteboard`
  - 案例/历史/对比 → `storyboard`
- `visualBrief`：概念一句话、必须出现的 2–4 个要素、不能出现的 1–2 个错误/编造项、alt 文本。
- 来源模式继续要求逐字引用；分镜不能引入资料外的参数。

### 0.3 渲染与交互

- `DemoSkillDiagram` 按风格切换配色与节点形态；保留现有 4 种布局（flow/layers/cycle/grid）。
- 播放器显示“技能 · 风格”，允许临时切换风格预览，不改变已保存课程。
- 每段动画有可读字幕（步骤 detail 已有）和 alt 文本；保留暂停/单步/重播。
- 渲染失败或旧数据缺字段时回退到 `technical-line`，不白屏。

### 0.4 草稿确认

- 草稿预览增加“视觉分镜”卡：每节列出 skill/style、concept、mustShow、mustNotShow。
- 最终确认前增加“我已查看视觉分镜，图和动画与讲解一致”的确认项；与来源确认一起作为保存门禁。
- 多轮完善后重置视觉确认，避免旧确认覆盖新内容。

### 0.5 本次已实现

- `LessonDemo` 增加 `style`、`visualBrief`；服务端按内容回退，旧数据前端回退。
- 生成提示与重写提示都要求 skill/style/visualBrief。
- 播放器支持 4 种风格，显示“技能 · 风格”，可临时切换预览。
- 草稿页增加视觉分镜列表和“已查看视觉分镜”确认；多轮完善后重置确认。
- 测试覆盖风格回退、分镜回退；58 项通过。

### 0.6 内容块（下一步）

- 新增 `LessonBlock`：`intro / explanation / figure / animation / case / exercise / callout`。
- 生成仍先产出 sections/demos，服务端归一化为 blocks；前端逐步改为 block renderer，旧 sections 继续兼容。
- 验收：学习页可按 block 渲染；旧课程不迁移也能正常显示；块级引用和 alt 文本可追踪。

### 0.7 验收

- 新生成课程每节 2 个演示，均有 skill/style/visualBrief。
- 旧课程无 style 时自动回退，播放器不报错。
- 三种风格在桌面和手机可读；对比度满足基本可读性。
- 测试覆盖风格回退、分镜回退、草稿门禁；构建通过。

## Phase 1：渲染管线（2–4 周）

- 增加 `renderTarget`: `svg | remotion | manim`；Phase 0 先全部 `svg`，Phase 1 只对高价值内容渲染视频。
- 新增独立 render worker（不要放在 API 进程里），任务表 + 队列；失败回退 SVG。
- 先做 4 个模板：process、layers/cutaway、timeline、cause-effect；每个模板有槽位 schema 和校验。
- Remotion 渲染流程、字幕、poster；对象存储 + CDN；按 `contentHash + template + style` 缓存。
- 成本控制：每节课最多 1 个视频；优先 30–60 秒；低带宽/移动端默认加载 poster。
- 验收：渲染任务可重试、幂等、可取消；视频有字幕/文字稿；失败不阻塞学习。

## Phase 2：学习路径与练习（3–5 周）

- 主题先修 DAG：课程 → 主题 → 先修关系；课程页显示“先学这些”。
- 放置测：按主题抽题，达标则跳过；不达标进入最短路径。
- FSRS 替代/兼容 Leitner：保留旧复习数据，按卡片难度和回忆评分调度。
- 测验提示：hint → scaffold → 答案解析；错题关联知识组件。
- 验收：首页“今天学什么”先复习后新主题；掌握度只由可观察证据更新。

## Phase 3：来源研究与学习者记忆（3–5 周）

- 研究阶段：多视角问题 → 来源候选 → 大纲 → 生成；可信域名 allowlist（edu.cn、arxiv.org、标准机构、厂商文档）。
- 来源覆盖：每个关键结论至少一个引用；冲突来源提示；来源变更后重新核对引用。
- 学习者记忆图：目标 → 课程 → 模块；证据来自答题、复习、笔记、完成度、自评；图可编辑。
- 验收：引用覆盖率可量化；LLM 推断只做建议，不直接标记“已掌握”。

## Phase 4：Manim/3D/语音与效果验证

- Manim worker 只服务数学/几何/光学/波动；3D 剖面最后做。
- 旁白 + 字幕 + 文字稿；中文语音可选。
- A/B：不同风格/表征对迁移题、7 天/30 天保持的影响；不以播放完成率作为学习效果。
- 验收：有对照实验和延迟测试，再决定是否扩大视频比例。

## 优先级与风险

1. 先视觉分镜和风格，不改学习数据模型，风险最低。
2. 渲染视频成本高，必须缓存、限流、可回退。
3. 学习路径改动大，先做只读主题图，再做调度。
4. 来源研究先做可信域名和覆盖率，不做无边界全网抓取。
5. 不用生成式写实图替代技术示意图；不让模型在请求时自由写动画代码。

## 进度记录

### 2026-11-26

- Phase 0.6 内容块：已加 `LessonBlock`（讲解/案例/练习/演示），服务端生成 blocks，学习页按块渲染；旧课程无 blocks 时前端派生。
- Phase 2 复习：复习调度从 Leitner 盒号升级为 FSRS 卡片（稳定性、难度、reps、lapses、state、scheduled_days），保留 box 作为旧界面兼容；首答才更新课程复习，复习作答单独更新。
- Phase 2 提示：测验增加 `hint` 字段和“给个提示”按钮；模型未给 hint 时按钮不显示。
- Phase 3 来源覆盖：草稿页和评测脚本按讲解段检查引用覆盖；未覆盖的段会提示。
- Phase 4 语音（MVP）：学习页用浏览器 SpeechSynthesis 朗读本节，支持暂停/继续/停止，不上传内容。
- 验证：64 个测试通过，构建、lint、API 健康检查通过；FSRS 用临时用户实测写入 stability/difficulty/state/due_at。
- 仍未完成：Phase 1 视频渲染 worker、主题先修图/放置测、STORM 式来源研究、学习者记忆图、Manim/3D、真实学习效果 A/B。

### 2026-11-26 Phase 1 MVP（视频渲染）

- `server/visualRender.js`：把 skill/style/steps 渲染成 960×540、8fps 的 MP4；Puppeteer 逐帧截图，ffmpeg H.264 编码。
- 缓存键按规范化后的演示内容哈希；同内容命中缓存；渲染任务串行排队，避免并发打满。
- API：`POST /api/ai/visuals/render`（登录 + 12 次/小时/IP）和受保护的视频文件 GET。
- 学习页演示播放器增加“导出视频”，完成后可打开/下载；失败显示错误，不影响页面动画。
- 已验证：直接渲染 36 帧、约 1.5 秒生成 30 KB MP4；走 API 登录后渲染并取回视频，200、`video/mp4`。
- 限制：这是 **2D 步进图视频**，不是 Remotion/Manim；没有旁白音轨、对象存储/CDN、分布式 worker。Puppeteer 目前仍在 devDependencies，生产环境需确保安装；ffmpeg 是系统依赖。

### 2026-11-26 Phase 2 先修与放置测（MVP）

- 生成课程时为每节写入 `prerequisites`（当前按章节顺序，前一节为先修）；旧课程由前端用上一节回退。
- 学习页显示“建议先学”，先修未完成时给出链接，但不强制锁课。
- 新增 `/placement/:courseId`：每节抽一道题，提交后给出建议起点和逐节结果；结果只作建议，不自动标记掌握。
- 放置测事件 `placement_completed` 已加入学习事件白名单；匿名可用，登录后记录。
- 限制：先修目前是线性章节顺序，不是完整主题 DAG；放置测每节只抽第一题，未做难度自适应。

### 2026-11-26 放置测与先修补充

- 放置测页面已接 `/placement/:courseId`，每节抽第一题，结果只给建议起点，不自动写掌握度；已用芯片课 6 节页面截图验证。
- 学习页新增“建议先学”和“放置测”入口。
- 视频渲染增加系统 Chrome 回退（`PUPPETEER_EXECUTABLE_PATH` 或常见安装路径），避免 Puppeteer 自带浏览器缺失时导出失败；系统 Chrome 回退实测 24 帧约 1.5 秒。

### 2026-11-26 Phase 3 基础版

- 新增 `getLearningGraph` 和 `GET /api/learning/graph`：按课程→章节聚合完成度、首答正确率、待复习数；只使用完成记录、首答和复习证据，不让 LLM 猜掌握度。
- 学习统计页新增“学习地图”：章节节点、先修连线、完成/进行中/未开始、首答掌握百分比和待复习标记。
- 新增公开网页来源导入 `POST /api/ai/documents/fetch-url`：只允许公开 HTTP(S)，拦截本机/内网/非 HTML/超大页面，正文上限 50,000 字符；抓取后仍必须填写来源类型和出版方。
- 学习页显示讲解段引用覆盖；草稿和评测脚本已有同类检查。
- 限制：没有 STORM 式多视角搜索/多来源冲突分析；网页导入只是一份来源，不是完整研究管线。

### 2026-11-26 Phase 4 MVP 与收束

- 分层/剖面演示增加 CSS 3D 透视切换，不引入 Three.js。
- 新增 `/api/learning/effect`：放置测基线 → 课程首答准确率的前后对照，明确不是随机实验。
- 最终验收报告：`docs/final-implementation-report.md`；64 项测试、构建、lint、健康检查通过。
- 生产级缺口见最终报告第 4 节。

### 2026-11-26 生产基线

- 生产依赖漏洞清零（react-router-dom 7.18.7）；CI 增加 lint/lint:server/audit:prod。
- 配置校验、JSON 日志/请求 ID、health/ready/metrics、HSTS/CSP/Secure Cookie、优雅停机。
- Dockerfile、生产 compose、部署/备份/指标文档；production 模式冒烟通过。
- Docker 多阶段镜像构建成功，生产容器连接外部 MySQL 后 health/ready 通过。
- 仍需：持久化任务 worker、版本化迁移链、分布式限流、E2E/压测、真实 A/B。

### 2026-11-26 持久化队列、迁移与 E2E

- API 生成/完善/视频任务改为数据库入队；独立 worker 租约认领、心跳、重试、取消、停机重新入队、类型过滤。
- 实测视觉任务 202→completed→视频 200；实测 3 节生成任务由 worker 完成。
- `schema_migrations` 增加 version 2 `durable_job_heartbeat`，实际新增 `heartbeat_at` 并由心跳写入。
- 新增 `npm run e2e:smoke`：HTTP 注册 → 视觉任务 → worker → 视频 → 清理。
- 分布式限流：生产 MySQL 计数桶已接，开发内存桶；实测第三次请求 429。
- 仍未完成：完整历史迁移链、压测/真实 A/B、render-worker 镜像验证。
