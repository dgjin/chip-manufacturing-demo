# 精编课程与生成质量对齐

恒美、新美两门课是人工整理出来的「样板」：每节 5 段、双动画带分镜、逐字引用、参数标口径。这份文档说明这套标准怎么被固化进项目，以及 AI 生成怎么向它靠拢。

## 一、标准是唯一的：`server/courseQuality.js`

规则只写一处，三处共用：生成提示词、生成后校验、内容包入库检查。检查分两级：

**blocking（结构问题，必须重写）**

- 段落 4–5 段，且必须有「案例演示」和「动手练习」段
- 动画正好 2 段，包含 `principle` 与 `process`，每段 3–6 步
- 测验 3–5 道、每题 4 个选项；学习目标 2–4 条；要点 3–5 条
- 段落标题不重复

**style（风格问题，只提示与重试，不阻断）**

- 讲解段 260 字以上、900 字以内
- 案例按「第一步、第二步…（至少三步）」展开
- 延伸案例要给出「场景」
- 动画必须有 `visualBrief`（concept / mustShow ≥2 / mustNotShow ≥1 / altText 20–120 字）
- 带单位的数值必须交代口径（典型值 / 约 / 常见 / 属推断）
- 正文不能残留 Markdown 标记

`EXPERT_RULES` 是同一套规则的提示词版本，被拼进 `server/ai.js` 的 lesson prompt（第 10 条）。

## 二、生成链路的改动

`server/ai.js` 在生成一节之后多了一道 `qualityGate`：

```
模型输出 → lessonIssues（原有结构校验）→ normalizeLesson → qualityGate（精编标准）
        ├─ blocking 不为空 → 带着问题重试（最多 2 次）
        ├─ 只有 style     → 返回结果，同时 console.warn 记录
        └─ 都为空         → 直接返回
```

重写章节（`regenerateLesson`）走同一道门。这样新生成的课在结构上不会再出现「没有案例」「动画只有一段」「没有分镜」这类问题；风格类差距会以告警形式留在日志里，便于后续调提示词。

## 三、内容包：`content/courses/`

```
content/courses/
  index.mjs            # curatedCourses：两门课的元信息 + 章节
  hengmei/{meta,lessons-a,lessons-b}.mjs
  xinmei/{meta,lessons-a,lessons-b}.mjs
```

入库前先过标准检查，结构不过直接拒绝写入：

```bash
npm run content:seed                 # 两门课，写本地 MySQL + 线上 D1
node scripts/content-seed.mjs --course=hengmei   # 只处理一门（按 id 片段）
node scripts/content-seed.mjs --mysql            # 只写本地
```

内容改过之后要跑两条命令，线上才会有对应的语音：

```bash
npm run content:seed
npm run narration:build -- --voices=warm,lively,sunny,news --concurrency=8
npm run build && npx wrangler deploy
```

## 四、音频与内容一致性

音频文件名是「课程id**章节id**音色\_\_内容hash」。改了正文，hash 变，旧音频自动失效（前端会退回浏览器语音），重跑生成脚本即可补上；旧文件会留在目录里，用 `scripts/narration-prune.mjs` 清掉：

```bash
node scripts/narration-prune.mjs            # 打印会删哪些，不真删
node scripts/narration-prune.mjs --apply    # 真删
```

## 五、踩过的坑

- MySQL 的 `created_at` 不接受 `2026-12-02T04:39:22.635Z` 这种 ISO 字符串，入库要传 `Date` 对象；D1 反而要 ISO 字符串。`content-seed.mjs` 里两种都处理了。
- 在 `node -e` 里用模板字符串拼文件名，`${}` 会被 shell 先展开，导致脚本静默算错——涉及删除的脚本一律写成 `.mjs` 文件再跑（`narration-prune.mjs` 就是这么来的）。
- 提示词里加规则不会立刻改变模型行为，`qualityGate` 的 blocking 只覆盖结构项，风格项靠重试与告警逐步收敛。
