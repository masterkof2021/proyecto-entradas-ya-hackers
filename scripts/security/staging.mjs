import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const root = resolve(import.meta.dirname, '../..');
const dir = resolve(root, '.local/docker-cyberlens');
const stateFile = resolve(dir, 'deployment.json');
const command = process.argv[2] ?? 'status';
function run(file, args, { capture = false, optional = false, env, input } = {}) {
  const result = spawnSync(file, args, { cwd: root, windowsHide: true, encoding: 'utf8',
    stdio: capture || input !== undefined ? ['pipe', 'pipe', 'pipe'] : 'inherit', input, env: env ?? process.env });
  if (result.status !== 0 && !optional) throw new Error(`Fallo ${file} ${args[0]}; revisar el proceso local.`);
  return result.status === 0 ? result.stdout?.trim() : undefined;
}
const docker = (args, options) => run('docker', args, options);
const previous = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : undefined;
const revision = command === 'stop' && previous ? previous.revision : run('git', ['rev-parse', 'HEAD'], { capture: true });
if (!/^[a-f0-9]{40}$/.test(revision ?? '')) throw new Error('No se pudo identificar la revision.');
const env = { ...process.env, ENTRADASYA_DOCKER_PROFILE: 'cyberlens', ENTRADASYA_STAGING_REVISION: revision };
const launch = action => run(process.execPath, ['scripts/docker-local.mjs', action], { env });

if (command === 'stop') { launch('stop'); process.exit(0); }
if (command === 'status') { if (previous) console.log(JSON.stringify(previous, null, 2)); launch('status'); process.exit(0); }
if (command !== 'start') throw new Error('Uso: node scripts/security/staging.mjs [start|status|stop]');
if (run('git', ['status', '--porcelain', '--untracked-files=no'], { capture: true })) {
  throw new Error('Primero guardar los cambios tracked en un commit; no declarar un SHA de codigo modificado.');
}
mkdirSync(dir, { recursive: true });
launch('start');
if (previous?.provider === 'localhost.run') {
  run(process.execPath, ['scripts/security/staging-ssh-tunnel.mjs']);
  process.exit(0);
}
const services = ['web', 'auth', 'events', 'orders', 'payments', 'tickets', 'notifications', 'checkin'];
const images = services.map(service => {
  const instance = JSON.parse(docker(['inspect', `eya-scan-${service}`], { capture: true }))[0];
  const image = JSON.parse(docker(['image', 'inspect', instance.Image], { capture: true }))[0];
  if (image.Config.Labels?.['org.opencontainers.image.revision'] !== revision) throw new Error(`Revision incorrecta en ${service}.`);
  if (service !== 'web' && Object.keys(instance.HostConfig.PortBindings ?? {}).length) throw new Error(`Puerto backend publicado: ${service}.`);
  return { service, imageId: instance.Image, revision };
});
const name = 'eya-scan-tunnel';
const existing = docker(['inspect', name], { capture: true, optional: true });
if (existing) {
  const tunnel = JSON.parse(existing)[0];
  if (tunnel.Config.Labels?.['com.entradasya.project'] !== 'hackers-cyberlens') throw new Error('El nombre del tunel pertenece a otro proyecto.');
  if (!tunnel.State.Running) docker(['start', name]);
} else {
  docker(['run', '-d', '--name', name, '--label', 'com.entradasya.project=hackers-cyberlens',
    '--read-only', '--cap-drop=ALL', '--security-opt', 'no-new-privileges', '--memory', '128m', '--pids-limit', '64',
    '--network', 'entradasya-hackers-cyberlens',
    'cloudflare/cloudflared:2026.12.0@sha256:cfe98613e211b393c5dd7dfd7adc4d302a16d87d7601b5f193edf343cc1e0254',
    'tunnel', '--no-autoupdate', '--protocol', 'http2', '--url', 'http://web:8080']);
}
let url;
for (let i = 0; i < 60; i++) {
  const logs = spawnSync('docker', ['logs', name], { encoding: 'utf8', windowsHide: true });
  url = [...(logs.stdout + logs.stderr).matchAll(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/g)].at(-1)?.[0];
  if (url) break;
  await delay(1000);
}
if (!url) throw new Error('Cloudflare no devolvio una URL temporal; revisar docker logs eya-scan-tunnel.');
let verified = false;
for (let i = 0; i < 40; i++) {
  try {
    const response = await fetch(new URL('/.well-known/entradasya-revision.json', url), { redirect: 'error', signal: AbortSignal.timeout(8000), headers: { 'Cache-Control': 'no-cache' } });
    if (response.ok && (await response.json()).revision === revision) { verified = true; break; }
  } catch { /* El hostname temporal puede tardar en propagarse. */ }
  await delay(2000);
}
if (!verified) throw new Error('La URL HTTPS no confirma la revision construida. No configurar el escaneo.');
// Adaptar solo las portadas de los nueve datos sinteticos de esta base de staging.
const { editorialEvents } = await import('../../shared/editorial-events.ts');
const updates = editorialEvents.map(event => {
  if (!/^[a-f0-9-]{36}$/.test(event.id) || !/^[a-z0-9-]+\.webp$/.test(event.image)) throw new Error('Dato editorial invalido.');
  return `UPDATE events SET image_url='${url}/eventos-demo/${event.image}' WHERE id='${event.id}';`;
});
docker(['exec', '-i', 'eya-scan-postgres', 'psql', '-X', '-q', '-U', 'entradasya', '-d', 'events_db', '-v', 'ON_ERROR_STOP=1'],
  { capture: true, input: updates.join('\n') + '\n' });
const health = await fetch(new URL('/health', url), { signal: AbortSignal.timeout(10000) });
if (!health.ok) throw new Error('El frontend no esta saludable.');
const mutation = await fetch(new URL('/api/auth/register', url), { method: 'POST', body: '{}', signal: AbortSignal.timeout(10000) });
if (mutation.status !== 405) throw new Error('El staging publico debe bloquear escrituras.');
const state = { revision, url, verifiedAt: new Date().toISOString(), readOnly: true, temporary: true,
  network: 'entradasya-hackers-cyberlens', images, stopCommand: 'node scripts/security/staging.mjs stop' };
writeFileSync(stateFile, JSON.stringify(state, null, 2) + '\n');
console.log(JSON.stringify({ url, revision, health: 'passed', writes: 'blocked', images: images.length }));
