import test from 'node:test';
import assert from 'node:assert/strict';
import { scanCyberlens, validateResult } from './cyberlens.mjs';
import { verifyStaging } from './verify-staging.mjs';

const target = 'https://staging.example.test/';
test('staging confirma el SHA publico y bloquea revisiones distintas', async () => {
  const revision = 'a'.repeat(40);
  const deployment = { SECURITY_TARGET_URL: target, SECURITY_STAGING_REVISION: revision, EXPECTED_REVISION: revision };
  const fetcher = async (url, options) => {
    assert.equal(url.href, target + '.well-known/entradasya-revision.json');
    assert.equal(options.redirect, 'error');
    return { ok: true, json: async () => ({ revision }) };
  };
  assert.equal((await verifyStaging(deployment, fetcher)).deploymentVerified, true);
  await assert.rejects(verifyStaging(deployment, async () => ({ ok: true, json: async () => ({ revision: 'b'.repeat(40) }) })), /revision declarada/);
  await assert.rejects(verifyStaging({ ...deployment, EXPECTED_REVISION: 'b'.repeat(40) }, async () => assert.fail('No consultar revision incoherente')), /no coincide/);
});
const clean = () => ({
  status: 'completed', scan_id: 'current-run', url: target,
  summary: { total_tests: 50, vulnerabilities_found: 0, critical: 0, high: 0, medium: 0, low: 0 },
  vulnerabilities: [],
});
const env = {
  CYBERLENS_API_KEY: 'test-only-placeholder',
  CYBERLENS_API_BASE_URL: 'https://api.example.test/functions/v1/public-api-scan',
  SECURITY_TARGET_URL: target, EXPECTED_REVISION: 'revision-under-test', SECURITY_STAGING_REVISION: 'revision-under-test',
};
const response = data => ({ ok: true, json: async () => ({ success: true, data }) });
const fake = (rows, calls = []) => async (url, options) => {
  calls.push({ url, ...options });
  assert.ok(rows.length, 'No debe realizar solicitudes adicionales');
  return rows.shift();
};

test('acepta solo un escaneo terminado, con pruebas y sin hallazgos', () => {
  assert.equal(validateResult(clean(), 'current-run', target).status, 'passed');
});
test('verifica las pruebas HTTP enumeradas aunque el resumen superior cuente solo hallazgos', () => {
  const result = clean();
  result.summary.total_tests = 0;
  result.headers_analysis = { tests: Array.from({ length: 20 }, (_, i) => ({ testId: `check-${i}`, passed: true })), summary: { total: 20, passed: 20, failed: 0 } };
  assert.equal(validateResult(result, 'current-run', target).tests, 20);
  result.headers_analysis.tests[0].passed = false;
  assert.throws(() => validateResult(result, 'current-run', target), /inconsistentes/);
  result.headers_analysis.summary = { total: 20, passed: 19, failed: 1 };
  assert.throws(() => validateResult(result, 'current-run', target), /fallidas/);
});
test('bloquea todas las severidades y discrepancias del resumen', () => {
  for (const level of ['critical', 'high', 'medium', 'low']) {
    const result = clean(); result.summary[level] = 1;
    assert.throws(() => validateResult(result, 'current-run', target), /vulnerabilidades/);
  }
  const result = clean(); result.vulnerabilities.push({ severity: 'unknown' });
  assert.throws(() => validateResult(result, 'current-run', target), /hallazgos/);
});
test('bloquea informes incompletos, vacios, inconclusos o de otra ejecucion', () => {
  for (const mutate of [
    r => delete r.summary, r => delete r.summary.low, r => r.summary.low = '0',
    r => r.summary.total_tests = 0, r => delete r.vulnerabilities,
    r => r.scan_id = 'old-run', r => r.url = 'https://another.example.test/',
    r => r.status = 'failed', r => r.summary.inconclusive = 1,
  ]) {
    const result = clean(); mutate(result);
    assert.throws(() => validateResult(result, 'current-run', target));
  }
});
test('crea una ejecucion nueva, espera y conserva evidencia antes del bloqueo', async () => {
  const calls = [], saved = [], sleeps = [];
  const result = clean(); result.summary.low = 1; result.summary.vulnerabilities_found = 1;
  await assert.rejects(scanCyberlens(env, {
    fetcher: fake([response({ scan_id: 'current-run', poll_url: 'https://untrusted.example.test/' }), response({ status: 'running' }), response(result)], calls),
    sleep: async ms => sleeps.push(ms), save: async report => saved.push(report),
  }), /vulnerabilidades/);
  assert.equal(calls[0].method, 'POST');
  assert.equal(JSON.parse(calls[0].body).url, target);
  assert.ok(calls.every(c => c.url.startsWith(env.CYBERLENS_API_BASE_URL)));
  assert.ok(calls.every(c => c.redirect === 'error'));
  assert.equal(sleeps[0], 35000);
  assert.equal(saved[0].result.scan_id, 'current-run');
});
test('bloquea HTTP, fallos del proveedor y timeouts', async () => {
  for (const rows of [
    [{ ok: false, status: 401 }],
    [response({ scan_id: 'current-run' }), response({ status: 'failed' })],
    [response({ scan_id: 'current-run' }), { ok: true, json: async () => ({ success: false }) }],
  ]) {
    await assert.rejects(scanCyberlens(env, { fetcher: fake(rows), save: async () => {}, sleep: async () => {} }));
  }
  await assert.rejects(scanCyberlens(env, { timeoutMs: 1, fetcher: fake([response({ scan_id: 'current-run' }), response({ status: 'running' })]) }), /espera/);
});
test('sin configuracion o con staging desactualizado no hace solicitudes', async () => {
  for (const change of [{ CYBERLENS_API_KEY: '' }, { SECURITY_STAGING_REVISION: 'old' }, { CYBERLENS_API_BASE_URL: 'http://api.example.test' }, { SECURITY_TARGET_URL: 'https://localhost/' }]) {
    await assert.rejects(scanCyberlens({ ...env, ...change }, { fetcher: async () => assert.fail('No debe contactar al proveedor') }));
  }
});
