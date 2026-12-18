import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fetchVerified } from './network.mjs';

// Comprobar respuestas reales, incluidas rutas API y errores, antes de consumir cuota DAST.
export async function verifyHeaders(target, fetcher = fetch) {
  const base = new URL(target);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password) throw new Error('URL invalida para comprobar cabeceras.');
  const checks = [];
  for (const [path, expected] of [['/', 200], ['/assets/main.js', 200], ['/api/events', 200], ['/.well-known/entradasya-revision.json', 200], ['/internal', 404], ['/assets/security-test-not-found.js', 404]]) {
    const response = await fetchVerified(new URL(path, base), { fetcher });
    assert.equal(response.status, expected, `${path}: estado HTTP`);
    const headers = response.headers;
    assert.match(headers.get('strict-transport-security') ?? '', /(?:^|;)\s*max-age=63072000(?:;|$)/, `${path}: HSTS`);
    assert.equal(headers.get('x-frame-options'), 'DENY', `${path}: X-Frame-Options`);
    assert.equal(headers.get('referrer-policy'), 'strict-origin-when-cross-origin', `${path}: Referrer-Policy`);
    const permissions = headers.get('permissions-policy') ?? '';
    for (const directive of ['camera=(self)', 'microphone=()', 'geolocation=()', 'payment=()']) assert.ok(permissions.includes(directive), `${path}: ${directive}`);
    assert.match(headers.get('cache-control') ?? '', /(?:^|,)\s*no-store(?:,|$)/, `${path}: Cache-Control`);
    assert.equal(headers.has('server'), false, `${path}: no divulgar Server`);
    assert.equal(headers.get('x-content-type-options'), 'nosniff', `${path}: conservar nosniff`);
    assert.ok(headers.get('content-security-policy')?.includes("frame-ancestors 'none'"), `${path}: conservar CSP`);
    await response.arrayBuffer();
    checks.push({ path, status: response.status, headers: 'passed' });
  }
  return { target: base.href, checks, passed: true };
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  try { console.log(JSON.stringify(await verifyHeaders(process.argv[2] ?? process.env.SECURITY_TARGET_URL))); }
  catch (error) { console.error(`BLOQUEADO: ${error.message}`); process.exitCode = 1; }
}
