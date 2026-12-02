// 与运行时无关的错误类型：Express 与 Cloudflare Worker 共用。
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}
