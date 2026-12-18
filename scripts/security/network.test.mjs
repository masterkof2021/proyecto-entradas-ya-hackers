import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchVerified } from './network.mjs';
test('reintenta conexion transitoria conservando TLS y bloqueo de redireccion', async () => {
  let calls = 0;
  const response = new Response('ok');
  assert.equal(await fetchVerified('https://example.test/health', { wait: async () => {}, fetcher: async (_url, options) => {
    assert.equal(options.redirect, 'error');
    assert.ok(options.signal instanceof AbortSignal);
    if (++calls === 1) throw new TypeError('fetch failed');
    return response;
  } }), response);
  assert.equal(calls, 2);
});
test('no reintenta HTTP ni acepta fallo de transporte persistente', async () => {
  let calls = 0;
  assert.equal((await fetchVerified('https://example.test/', { fetcher: async () => { calls++; return new Response('', { status: 503 }); } })).status, 503);
  assert.equal(calls, 1);
  calls = 0;
  await assert.rejects(fetchVerified('https://example.test/', { attempts: 3, wait: async () => {}, fetcher: async () => { calls++; throw new TypeError('fetch failed'); } }), /fetch failed/);
  assert.equal(calls, 3);
});
