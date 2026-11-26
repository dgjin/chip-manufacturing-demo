# 生产部署与运维基线

## 1. 部署形态

```
Browser → HTTPS 反向代理 (Caddy/Nginx) → app:3002 → MySQL 8.4
```

- `app` 只监听 `127.0.0.1:3002`（compose）或容器内 `0.0.0.0`，由反向代理终止 TLS。
- `WEB_ORIGIN` 必须写最终 HTTPS 源，例如 `https://learn.example.com`；生产配置校验会拒绝 HTTP。
- MySQL 不暴露公网；compose 仅绑定 `127.0.0.1:3308` 供本机排查。
- `.data/` 必须挂载持久卷：模型密钥、视频缓存和本地状态都在这里。

启动：

```bash
cp .env.example .env
# 至少设置 DB_PASSWORD、DB_ROOT_PASSWORD、WEB_ORIGIN、METRICS_TOKEN
docker compose -f docker-compose.prod.yml up -d --build
```

首次启动用 `DB_SKIP_CREATE=1`，由 MySQL 初始化库和用户；应用只建表/迁移，不用 root。

## 2. 健康与就绪

- `GET /api/health`：进程存活，不查数据库，适合容器 liveness。
- `GET /api/ready`：执行 `SELECT 1`，数据库不可用返回 503，适合反向代理/编排 readiness。
- `GET /api/metrics`：需要 `Authorization: Bearer $METRICS_TOKEN`，返回请求数、5xx、渲染数、运行时长。
- 限流：生产默认 `RATE_LIMIT_BACKEND=mysql`，多 API 实例共享 `learning_rate_limits` 计数桶；开发默认 `memory`。

Prometheus 示例：

```yaml
scrape_configs:
  - job_name: zhixu
    authorization:
      credentials: ${METRICS_TOKEN}
    static_configs:
      - targets: ['127.0.0.1:3002']
```

## 3. 日志

- 生产 `NODE_ENV=production` 输出逐行 JSON，包含 `requestId`、method、path、status、duration、ip。
- 响应头 `X-Request-Id` 可用于串联反向代理和应用日志；错误响应也带 `requestId`。
- 不记录请求体、密码、API Key。

## 4. 备份与恢复

每日备份数据库和应用数据卷：

```bash
docker exec zhixu-mysql-prod sh -c \
  'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --events "$MYSQL_DATABASE"' \
  > backup-$(date +%F).sql
```

- 备份文件保留 7–30 天，存到对象存储并定期做恢复演练。
- `.data/` 里是加密模型密钥和视频缓存；至少保留密钥，丢失后用户需要重新填 API Key。
- 恢复顺序：先恢复数据库，再挂回 `.data` 卷，最后启动 app。

## 5. 视频渲染

容器默认 `VISUAL_RENDER_ENABLED=0`，因为 Puppeteer 在 devDependencies，且 API 镜像不装 Chrome/ffmpeg。

要启用：

1. 在镜像/宿主机安装 `ffmpeg` 和 Chrome/Chromium；
2. 安装包含 devDependencies 的依赖（或把 Puppeteer 单独装进渲染 worker 镜像）；
3. 设置 `VISUAL_RENDER_ENABLED=1` 和 `PUPPETEER_EXECUTABLE_PATH`。

生产建议用 `render-worker`（profile `render`）承载 Puppeteer/ffmpeg；API 只入队，不执行渲染。

## 6. 端到端冒烟

在 API 和 worker 都启动后：

```bash
npm run e2e:smoke
```

脚本会注册临时用户、创建视觉任务、等待 worker 完成、取回视频，然后删除临时账号。需要 `DB_PASSWORD` 可用于清理。

## 7. 发布检查

```bash
npm ci
npm run lint
npm run lint:server
npm audit --omit=dev --audit-level=high
npm test
npm run build
```

发布后：

```bash
curl -fsS https://learn.example.com/api/health
curl -fsS https://learn.example.com/api/ready
```

## 8. 任务 worker

- `worker` 服务执行生成/完善；`render-worker`（profile `render`）执行视频渲染。
- API 只入队，worker 用数据库租约认领、续租、重试、取消；服务重启不会直接丢掉排队任务。
- 详见 `docs/durable-workers.md`。

## 9. 已验证

- `docker build -t zhixu-app:prod-test .` 成功（多阶段构建，运行镜像只装生产依赖）。
- 生产容器用 `NODE_ENV=production` 连接到外部 MySQL，`/api/health` 返回 200，`/api/ready` 返回 `{"status":"ready"}`，JSON 日志带 requestId。
- 生产模式配置校验、HSTS/CSP、`/api/metrics` 无 token 404、SIGTERM 优雅停机均已实测。

## 10. 并发冒烟

```bash
npm run load:smoke
LOAD_PATH=/api/ready LOAD_REQUESTS=100 npm run load:smoke
```

默认 20 并发、200 次 liveness。实测 liveness p95 10ms、readiness p95 17ms、0 错误（本机单实例，不代表生产容量）。

## 11. 当前已知生产缺口

- 任务可以跨 API 重启保留并由 worker 续跑；但 worker 崩溃后会从头重跑，不是从中间步骤续跑。
- 视频渲染已可交给独立 render-worker，但还没有对象存储/CDN、音频轨和分布式重试。
- 数据库迁移仍是启动时建表 + `ensureColumn`，没有完整版本化迁移链。
- 没有真实学习效果 A/B；效果卡只是放置测前后的对照。
