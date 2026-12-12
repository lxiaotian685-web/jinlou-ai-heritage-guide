import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { withReadonlyDemo } = createRequire(import.meta.url)('../../frontend/cloudfunctions/bijiang-api/readonly-demo.js');

test('reviewer allowlist blocks all writes and private reads before invoking handler', async () => {
  const previous = { admin: process.env.BIJIANG_ADMIN_TOKEN, demo: process.env.BIJIANG_DEMO_TOKEN };
  process.env.BIJIANG_ADMIN_TOKEN = 'test-admin-only'; process.env.BIJIANG_DEMO_TOKEN = 'test-reviewer-only';
  let calls = 0;
  const wrapped = withReadonlyDemo(async (event) => {
    calls++;
    assert.equal(event.adminToken, 'test-admin-only');
    return { ok: true, response: { data: { authorized: true } } };
  });
  try {
    for (const [path,method] of [['/admin/home','PATCH'],['/admin/media/images','POST'],['/admin/recommendations','PUT'],['/admin/recommendations/a','DELETE'],['/admin/feedback','GET'],['/admin/recommendation-analytics','GET'],['/feedback','POST'],['/recommendations/track','POST'],['/admin/future-endpoint','GET']]) {
      const result = await wrapped({ path, method, adminToken:'test-reviewer-only' });
      assert.equal(result.error.code,'DEMO_READ_ONLY');
    }
    assert.equal(calls,0);
    const session = await wrapped({ path:'/admin/session',method:'POST',adminToken:'test-reviewer-only' });
    assert.equal(session.response.data.readOnly,true);
    await wrapped({ path:'/admin/dashboard',adminToken:'test-reviewer-only' });
    await wrapped({ path:'/admin/spots',method:'get',adminToken:'test-reviewer-only' });
    assert.equal(calls,3);
    await wrapped({ path:'/admin/home',method:'PATCH',adminToken:'test-admin-only' });
    assert.equal(calls,4);
  } finally {
    for (const [key,value] of [['BIJIANG_ADMIN_TOKEN',previous.admin],['BIJIANG_DEMO_TOKEN',previous.demo]]) {
      if(value===undefined) delete process.env[key]; else process.env[key]=value;
    }
  }
});

test('unconfigured or wrong demo token cannot be promoted to admin', async () => {
  const wrapped = withReadonlyDemo(async (event) => ({ token: event.adminToken }));
  assert.deepEqual(await wrapped({adminToken:'invalid'}),{token:'invalid'});
  assert.deepEqual(await wrapped({}),{token:undefined});
});
