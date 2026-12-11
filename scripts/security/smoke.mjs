// Prueba real de los tres escaneres extra contra muestras sinteticas aisladas.
// No modifica package-lock.json ni agrega credenciales reales al repositorio.
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { images } from './scan.mjs';

const dir = resolve('.local/security/smoke');
mkdirSync(dir, { recursive: true });
writeFileSync(resolve(dir, 'Dockerfile'), 'FROM alpine:latest\nUSER root\nCMD ["sh"]\n');
writeFileSync(resolve(dir, 'package-lock.json'), JSON.stringify({
  name: 'security-smoke-only', version: '1.0.0', lockfileVersion: 3,
  packages: { '': { name: 'security-smoke-only', version: '1.0.0', dependencies: { lodash: '4.17.20' } }, 'node_modules/lodash': { name: 'lodash', version: '4.17.20' } },
}));
// Prefijo de token con bytes aleatorios, no emitido por ningun proveedor y nunca verificado.
writeFileSync(resolve(dir, 'synthetic.txt'), 'github_token = "ghp_' + randomBytes(27).toString('hex').slice(0, 36) + '"\n');

const results = [];
for (const [tool, args, expected] of [
  ['checkov', ['--file', '/fixture/Dockerfile', '--framework', 'dockerfile', '--output', 'json'], 1],
  ['osv', ['scan', 'source', '--lockfile', '/fixture/package-lock.json', '--format', 'json'], 1],
  ['trufflehog', ['filesystem', '/fixture/synthetic.txt', '--no-verification', '--fail', '--json', '--no-update'], 183],
]) {
  const result = spawnSync('docker', ['run', '--rm', '--mount', `type=bind,source=${dir},target=/fixture,readonly`, images[tool], ...args], {
    windowsHide: true, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
  });
  // Un fallo de red/CLI NO cuenta como deteccion: verificar informe y codigo esperado.
  assert.equal(result.status, expected, `${tool}: salida inesperada ${result.status}. ${result.stderr}`);
  const report = tool === 'trufflehog' ? result.stdout.trim().split('\n').map(line => JSON.parse(line)) : JSON.parse(result.stdout);
  if (tool === 'checkov') assert.ok(report.summary.failed > 0);
  if (tool === 'osv') assert.ok(report.results.some(r => r.packages.some(p => p.vulnerabilities?.length > 0)));
  if (tool === 'trufflehog') assert.ok(report.length > 0 && report[0].DetectorName);
  results.push({ tool, expected, actual: result.status, detected: true });
  console.log(`${tool}: bloqueo por hallazgo comprobado (salida ${result.status}).`);
}
writeFileSync(resolve(dir, 'evidence.json'), JSON.stringify({ date: new Date().toISOString(), synthetic: true, results }, null, 2) + '\n');
