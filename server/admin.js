// 管理员判定：用环境变量 ADMIN_EMAILS（逗号分隔）覆盖默认名单。
const DEFAULT_ADMIN_EMAILS = 'dgjin@qq.com';

export function adminEmailList(raw = process.env.ADMIN_EMAILS) {
  return String(raw || DEFAULT_ADMIN_EMAILS)
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email, raw) {
  if (!email) return false;
  return adminEmailList(raw).includes(String(email).trim().toLowerCase());
}
