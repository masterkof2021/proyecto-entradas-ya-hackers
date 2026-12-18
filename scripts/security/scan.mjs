import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Versiones explicitas. Actualizar periodicamente junto con sus pruebas de CLI.
export const images = {
  hadolint: 'hadolint/hadolint:v2.16.1-alpine',
  gitleaks: 'zricethezav/gitleaks:v8.30.1',
  semgrep: 'semgrep/semgrep:1.189.0',
  checkov: 'bridgecrew/checkov:3.4.14',
  osv: 'ghcr.io/google/osv-scanner:v2.7.1',
  trufflehog: 'trufflesecurity/trufflehog:3.100.1',
  trivy: 'aquasec/trivy:0.77.0',
  grype: 'anchore/grype:v0.122.1',
  dockle: 'goodwithtech/dockle:v0.4.15',
};
export const services = ['web', 'auth', 'events', 'orders', 'payments', 'tickets', 'notifications', 'checkin'];
export const dockerfiles = [...services.map(s => s === 'web' ? 'web/Dockerfile' : `services/${s}/Dockerfile`), 'docker/Dockerfile.postgres.azure', 'docker/Dockerfile.mailpit.azure'];

export function scannerArgs(tool, service) {
  switch (tool) {
    case 'hadolint': return ['hadolint', '--failure-threshold', 'warning', '--format', 'json', ...dockerfiles];
    case 'gitleaks': return ['git', '/src', '--redact', '--exit-code', '1', '--report-format', 'json', '--report-path', '/reports/gitleaks.json'];
    case 'semgrep': return ['semgrep', 'scan', '--config', 'p/security-audit', '--error', '--strict', '--metrics=off', '--disable-version-check', '--json', '--output', '/reports/semgrep.json', 'services', 'shared', 'web/src', 'scripts', 'docker'];
    case 'checkov': return ['--directory', '/src', '--framework', 'dockerfile', '--skip-path', '\\.local', '--skip-path', 'node_modules', '--compact', '--output', 'json'];
    case 'osv': return ['scan', 'source', '--lockfile', '/src/package-lock.json', '--format', 'json'];
    // No contactar proveedores con secretos encontrados: reportar tambien los no verificados.
    case 'trufflehog': return ['git', 'file:///src', '--no-verification', '--fail', '--json', '--no-update'];
    case 'trivy': return ['image', '--input', '/reports/image.tar', '--scanners', 'vuln', '--exit-code', '1', '--format', 'json', '--output', `/reports/trivy-${service}.json`];
    case 'grype': return ['docker-archive:/reports/image.tar', '--config', '/config/grype.yaml', '--fail-on', 'negligible', '--output', 'json'];
    case 'dockle': return ['--input', '/reports/image.tar', '--exit-code', '1', '--exit-level', 'warn', '--format', 'json'];
    default: throw new Error(`Escaner desconocido: ${tool}`);
  }
}

export function run(tool, service) {
  const imageScan = ['trivy', 'grype', 'dockle'].includes(tool);
  if (imageScan && !services.includes(service)) throw new Error('Servicio invalido');
  const args = scannerArgs(tool, service);
  const reportDir = resolve('.local/security', imageScan ? service : tool);
  mkdirSync(reportDir, { recursive: true });
  const stdoutFile = resolve(reportDir, `${tool}${service ? '-' + service : ''}.json`);
  const captured = ['hadolint', 'checkov', 'osv', 'trufflehog', 'grype', 'dockle'].includes(tool);
  const mount = imageScan ? [] : ['--mount', `type=bind,source=${process.cwd()},target=/src,readonly`, '--workdir', '/src'];
  if (tool === 'grype') mount.push('--mount', `type=bind,source=${resolve('security/grype.yaml')},target=/config/grype.yaml,readonly`);
  const result = spawnSync('docker', ['run', '--rm', ...mount, '--mount', `type=bind,source=${reportDir},target=/reports`, images[tool], ...args], {
    windowsHide: true, stdio: ['ignore', captured ? 'pipe' : 'inherit', 'inherit'], maxBuffer: 64 * 1024 * 1024,
  });
  if (captured) {
    if (tool === 'trufflehog') {
      // TruffleHog incluye Raw/RawV2 y otros datos sensibles: conservar solo ubicacion y detector.
      const findings = (result.stdout?.toString() ?? '').split(/\r?\n/).filter(Boolean).map(line => {
        const finding = JSON.parse(line);
        return { DetectorName: finding.DetectorName, Verified: finding.Verified, SourceMetadata: finding.SourceMetadata };
      });
      writeFileSync(stdoutFile, JSON.stringify(findings, null, 2) + '\n');
    } else writeFileSync(stdoutFile, result.stdout ?? '');
  }
  const status = result.status ?? 2;
  writeFileSync(resolve(reportDir, `${tool}-status.json`), JSON.stringify({ tool, image: images[tool], service, status, passed: status === 0, date: new Date().toISOString() }, null, 2) + '\n');
  // No imprimir secretos ni fragmentos de codigo del informe en los logs.
  console.log(`${tool}: ${status === 0 ? 'APROBADO' : 'BLOQUEADO'} (salida ${status}). Informes: ${reportDir}`);
  if (result.error) console.error(result.error.message);
  return status;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  try { process.exitCode = run(process.argv[2], process.argv[3]); }
  catch (error) { console.error(error.message); process.exitCode = 2; }
}
