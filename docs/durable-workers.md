# 持久化任务 worker

## 结构

- API 只写 `learning_generation_jobs`，返回 `202 { jobId }`，不在请求进程里跑生成。
- 独立 `server/worker.js` 轮询数据库，用 `SELECT ... FOR UPDATE SKIP LOCKED` 认领任务。
- 同一任务有 `attempts / max_attempts / lease_until / worker_id / heartbeat_at`；worker 每 30 秒续租，租约 10 分钟。
- 失败可重试：5xx/网络错误最多 3 次，间隔按尝试次数退避；4xx 直接失败。
- 取消：API 写 `cancel_requested`；运行中的 worker 每 2 秒检查并 abort，完成状态不会覆盖取消。
- worker 停机时当前任务重新入队，不直接判失败；用户主动取消才标记 cancelled。
- 旧任务没有 `input_json` 不会被认领。

## 启动

```bash
npm run worker                 # 生成 + 完善 + 视频
WORKER_TYPES=generation,refinement npm run worker
WORKER_TYPES=visual npm run worker
```

开发模式的 `npm run dev` 已经同时启动 API、worker 和 Vite。

## 生产容器

- `docker-compose.prod.yml` 的 `worker`：生成/完善，不装 Chrome。
- `render-worker`（profile `render`）：`Dockerfile.worker`，装 Chromium/ffmpeg，只认领 `visual`。该镜像本轮未完成构建验证（Chromium 下载过慢）；本地 worker 视频渲染已实测。
- API 的 `VISUAL_RENDER_ENABLED=0` 只影响同步渲染接口；视频任务由 render-worker 执行。
- API 与 worker 共享 `.data` 卷，视频文件由 API `/api/ai/visuals/assets/:name` 提供。

## 已实际验证

- 视觉任务：API `POST /api/ai/visuals/jobs` 返回 202；worker 认领；轮询到 `completed`；视频资产 200、`video/mp4`，24 帧约 1.9 秒。
- 生成任务：临时用户复制模型配置，API 入队 3 节手冲咖啡课程；worker 完成 `completed`，返回 3 节课程。
- 任务失败/取消/租约恢复的代码路径已实现；取消与租约恢复未做长时间压测。
- E2E：`npm run e2e:smoke` 实测注册 → 入队 → worker → 视频 → 清理。

## 仍未完成

- worker 进程崩溃后任务会从**开头重新执行**，不是从第 N 节续跑；生成成本会重复。
- 数据库迁移仍是启动建表 + `ensureColumn`，没有完整版本化迁移链。
- 限流仍是单进程内存桶；多 API 实例需要 Redis/网关限流。
- 没有 E2E/并发压测和真实学习效果 A/B。
