'use strict';

const { timingSafeEqual } = require('node:crypto');
function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

// Explicit allowlist: a new admin endpoint is never exposed to reviewers by default.
exports.withReadonlyDemo = (handler) => async (event = {}, context) => {
  const demo = process.env.BIJIANG_DEMO_TOKEN;
  const admin = process.env.BIJIANG_ADMIN_TOKEN;
  if (!equal(demo, event.adminToken) || equal(demo, admin)) return handler(event, context);
  const method = String(event.method || 'GET').toUpperCase();
  const session = event.path === '/admin/session' && method === 'POST';
  const allowed = session || (method === 'GET' && ['/admin/dashboard', '/admin/spots'].includes(event.path));
  if (!allowed || !admin) return {
    ok: false, error: { code: 'DEMO_READ_ONLY', message: '评委演示仅供查看，不允许修改、上传、读取私密反馈或运营统计。' },
  };
  const result = await handler({ ...event, method, adminToken: admin }, context);
  if (session && result?.ok) return {
    ...result, response: { ...result.response, data: { ...result.response.data, role: 'reviewer', readOnly: true } },
  };
  return result;
};
