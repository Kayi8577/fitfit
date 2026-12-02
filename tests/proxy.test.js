import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProxyUrl } from '../js/services/ai.js';
import worker, { isAllowedOrigin } from '../worker/worker.js';

test('normalizeProxyUrl: appends /v1/messages once, strips slashes', () => {
  assert.equal(normalizeProxyUrl('https://x.workers.dev'), 'https://x.workers.dev/v1/messages');
  assert.equal(normalizeProxyUrl('https://x.workers.dev/'), 'https://x.workers.dev/v1/messages');
  assert.equal(normalizeProxyUrl('https://x.workers.dev/v1/messages'), 'https://x.workers.dev/v1/messages');
  assert.equal(normalizeProxyUrl('  https://x.workers.dev//  '), 'https://x.workers.dev/v1/messages');
  assert.equal(normalizeProxyUrl(''), '');
  assert.equal(normalizeProxyUrl(null), '');
});

test('isAllowedOrigin: empty allowlist admits everyone, otherwise exact match', () => {
  assert.equal(isAllowedOrigin('https://a.dev', ''), true);
  assert.equal(isAllowedOrigin(null, undefined), true);
  assert.equal(isAllowedOrigin('https://a.dev', 'https://a.dev'), true);
  assert.equal(isAllowedOrigin('https://a.dev', 'https://a.dev/'), true);
  assert.equal(isAllowedOrigin('https://evil.dev', 'https://a.dev, https://b.dev'), false);
  assert.equal(isAllowedOrigin('https://b.dev', 'https://a.dev, https://b.dev'), true);
});

const post = (headers = {}) => new Request('https://w.dev/v1/messages', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: '{}',
});

test('worker: OPTIONS preflight gets CORS headers', async () => {
  const res = await worker.fetch(
    new Request('https://w.dev/v1/messages', { method: 'OPTIONS', headers: { Origin: 'https://a.dev' } }),
    {},
  );
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://a.dev');
});

test('worker: rejects GET, unknown paths, bad origins and bad tokens', async () => {
  assert.equal((await worker.fetch(new Request('https://w.dev/', { method: 'GET' }), {})).status, 405);
  const badPath = await worker.fetch(new Request('https://w.dev/other', { method: 'POST', body: '{}' }), {});
  assert.equal(badPath.status, 404);
  const badOrigin = await worker.fetch(post({ Origin: 'https://evil.dev' }), { ALLOWED_ORIGINS: 'https://a.dev' });
  assert.equal(badOrigin.status, 403);
  const badToken = await worker.fetch(post({ Origin: 'https://a.dev', 'x-proxy-token': 'wrong' }), { PROXY_TOKEN: 'secret' });
  assert.equal(badToken.status, 401);
  const noToken = await worker.fetch(post(), { PROXY_TOKEN: 'secret' });
  assert.equal(noToken.status, 401);
});

test('worker: 500 when the API key secret is missing', async () => {
  const res = await worker.fetch(post({ 'x-proxy-token': 's' }), { PROXY_TOKEN: 's' });
  assert.equal(res.status, 500);
  const body = await res.json();
  assert.match(body.error, /ANTHROPIC_API_KEY/);
});
