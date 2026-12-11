// Alternativa de infraestructura cuando Cloudflare no puede crear un Quick Tunnel.
// No reconstruye ni cambia las imagenes desplegadas: toma su revision OCI comprobada.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { verifyStaging } from './verify-staging.mjs';
import { editorialEvents } from '../../shared/editorial-events.ts';

const dir = resolve('.local/docker-cyberlens');
mkdirSync(dir, { recursive: true });
function docker(args, input) {
  const r = spawnSync('docker', args, { windowsHide: true, encoding: 'utf8', input, maxBuffer: 8 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`Docker ${args[0]} fallo: ${r.stderr}`);
  return r.stdout.trim();
}
const images = ['web', 'auth', 'events', 'orders', 'payments', 'tickets', 'notifications', 'checkin'].map(service => {
  const container = JSON.parse(docker(['inspect', `eya-scan-${service}`]))[0];
  if (container.Config.Labels?.['com.entradasya.project'] !== 'hackers-cyberlens') throw new Error('Contenedor ajeno al staging.');
  const image = JSON.parse(docker(['image', 'inspect', container.Image]))[0];
  return { service, imageId: container.Image, revision: image.Config.Labels?.['org.opencontainers.image.revision'] };
});
const revision = images[0].revision;
if (!/^[a-f0-9]{40}$/.test(revision ?? '') || images.some(x => x.revision !== revision)) throw new Error('Las imagenes no comparten una revision verificable.');
const keyscan = spawnSync('ssh-keyscan', ['-T', '15', '-t', 'ed25519', 'localhost.run'], { windowsHide: true, encoding: 'utf8' });
const line = keyscan.stdout.split(/\r?\n/).find(s => /^localhost\.run ssh-ed25519 [A-Za-z0-9+/=]+$/.test(s));
if (!line) throw new Error('No se obtuvo la clave SSH del proveedor.');
const fingerprint = 'SHA256:' + createHash('sha256').update(Buffer.from(line.split(' ')[2], 'base64')).digest('base64').replace(/=+$/, '');
// Publicada por el proveedor: https://localhost.run/docs/security
if (fingerprint !== 'SHA256:pG6qrBxubYfWa1Zadu/V0NUgjEDiBds/7e2xzte/QNM') throw new Error('La clave SSH no coincide con la huella oficial.');
const knownHosts = resolve(dir, 'localhost-run-known-hosts');
writeFileSync(knownHosts, line + '\n');
docker(['build', '--tag', 'eya-security-ssh:local', '-'],
  'FROM alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf\nRUN apk add --no-cache openssh-client\nUSER nobody\nENTRYPOINT ["ssh"]\n');
const name = 'eya-scan-tunnel';
const old = JSON.parse(docker(['inspect', name]))[0];
if (old.Config.Labels?.['com.entradasya.project'] !== 'hackers-cyberlens') throw new Error('No reemplazar un tunel ajeno.');
if (!old.State.Running) {
docker(['rm', name]);
docker(['run', '-d', '--name', name, '--label', 'com.entradasya.project=hackers-cyberlens',
  '--read-only', '--cap-drop=ALL', '--security-opt', 'no-new-privileges', '--memory', '64m', '--pids-limit', '32',
  '--mount', `type=bind,source=${knownHosts},target=/known_hosts,readonly`, '--network', 'entradasya-hackers-cyberlens',
  'eya-security-ssh:local', '-o', 'UserKnownHostsFile=/known_hosts', '-o', 'StrictHostKeyChecking=yes',
  '-o', 'HostKeyAlgorithms=ssh-ed25519', '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes',
  '-o', 'PreferredAuthentications=none', '-o', 'ServerAliveInterval=30', '-o', 'ExitOnForwardFailure=yes',
  '-R', '80:web:8080', 'nokey@localhost.run', '--', '--output', 'json']);
} else if (!old.Config.Image.startsWith('eya-security-ssh:')) {
  throw new Error('El tunel activo usa otro proveedor; no reemplazarlo.');
}
let url;
for (let i = 0; i < 60; i++) {
  const r = spawnSync('docker', ['logs', name], { windowsHide: true, encoding: 'utf8' });
  for (const line of (r.stdout + r.stderr).split(/\r?\n/).reverse()) {
    if (!line.startsWith('{')) continue;
    try {
      const event = JSON.parse(line);
      if (event.type === 'run.localhost.tunnel.registered' && /^[a-z0-9.-]+\.(?:lhr\.life|localhost\.run)$/.test(event.data?.address ?? '')) {
        url = 'https://' + event.data.address; break;
      }
    } catch { /* Ignorar lineas que no son eventos JSON. */ }
  }
  if (url) break;
  await delay(1000);
}
if (!url) throw new Error('No hay URL HTTPS; revisar docker logs eya-scan-tunnel.');
let verified = false;
for (let i = 0; i < 30; i++) {
  try { await verifyStaging({ SECURITY_TARGET_URL: url, SECURITY_STAGING_REVISION: revision }); verified = true; break; }
  catch { await delay(2000); }
}
if (!verified) throw new Error('El endpoint HTTPS no confirma el SHA; no iniciar CyberLens.');
const sql = editorialEvents.map(event => {
  if (!/^[a-f0-9-]{36}$/.test(event.id) || !/^[a-z0-9-]+\.webp$/.test(event.image)) throw new Error('Dato editorial invalido.');
  return `UPDATE events SET image_url='${url}/eventos-demo/${event.image}' WHERE id='${event.id}';`;
}).join('\n');
docker(['exec', '-i', 'eya-scan-postgres', 'psql', '-X', '-q', '-U', 'entradasya', '-d', 'events_db', '-v', 'ON_ERROR_STOP=1'], sql);
const response = await fetch(new URL('/api/auth/register', url), { method: 'POST', body: '{}', signal: AbortSignal.timeout(15000) });
if (response.status !== 405) throw new Error('El staging debe bloquear escrituras.');
const state = { revision, url, provider: 'localhost.run', fingerprint, verifiedAt: new Date().toISOString(),
  readOnly: true, temporary: true, images, stopCommand: 'node scripts/security/staging.mjs stop' };
writeFileSync(resolve(dir, 'deployment.json'), JSON.stringify(state, null, 2) + '\n');
console.log(JSON.stringify({ url, revision, writes: 'blocked', images: images.length }));
