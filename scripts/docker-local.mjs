import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { imageName as image, containerName as container, supportImages } from './docker-names.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const staging = process.env.ENTRADASYA_DOCKER_PROFILE === 'cyberlens';
const revision = process.env.ENTRADASYA_STAGING_REVISION;
const local = resolve(root, staging ? '.local/docker-cyberlens' : '.local/docker');
const backends = ['auth', 'events', 'orders', 'payments', 'tickets', 'notifications', 'checkin'];
const services = ['web', ...backends];
const project = staging ? 'hackers-cyberlens' : 'hackers';
const prefix = staging ? 'entradasya-hackers-cyberlens' : 'entradasya-hackers';
const label = `com.entradasya.project=${project}`;
const port = name => 3001 + backends.indexOf(name);
const webUrl = staging ? 'http://localhost:28080' : 'http://localhost:18080';

function docker(args, { capture = false, input, optional = false } = {}) {
  const result = spawnSync('docker', args, {
    cwd: root, encoding: 'utf8', windowsHide: true,
    stdio: capture || input !== undefined ? ['pipe', 'pipe', 'pipe'] : 'inherit', input,
  });
  if (result.error) throw result.error;
  if (result.status !== 0 && !optional) {
    // No imprimir entradas SQL ni archivos de entorno con secretos.
    throw new Error(`Docker fallo: ${args.slice(0, 2).join(' ')}. ${capture ? result.stderr.trim() : ''}`);
  }
  return result.status === 0 ? (result.stdout ?? '').trim() : undefined;
}

function inspect(name) {
  const result = docker(['inspect', '--type', 'container', container(name)], { capture: true, optional: true });
  return result ? JSON.parse(result)[0] : undefined;
}

function assertOwned(current) {
  if (current?.Config.Labels?.['com.entradasya.project'] !== project) {
    throw new Error('El nombre ya pertenece a un contenedor ajeno al proyecto. No se modifico.');
  }
}

function buildImage(name) {
  if (!services.includes(name)) throw new Error('Servicio desconocido: ' + name);
  const source = staging ? ['--build-arg', `SOURCE_REVISION=${revision}`, '--label', `org.opencontainers.image.revision=${revision}`] : [];
  docker(['build', ...source, '-f', name === 'web' ? 'web/Dockerfile' : `services/${name}/Dockerfile`, '-t', image(name), '.']);
}

function ensureImages(targets) {
  for (const name of targets) {
    if (!services.includes(name)) throw new Error('Servicio desconocido: ' + name);
  }
  const missing = targets.filter(name => docker(['image', 'inspect', image(name)], { capture: true, optional: true }) === undefined);
  if (!missing.length) return;
  console.log(`Faltan imagenes locales: ${missing.join(', ')}. Se construiran desde los Dockerfiles del proyecto.`);
  console.log('La primera construccion necesita Internet para descargar las bases y dependencias.');
  for (const name of missing) buildImage(name);
}

function prepare() {
  mkdirSync(local, { recursive: true });
  const path = resolve(local, 'secrets.json');
  const keys = ['POSTGRES_PASSWORD', 'JWT_SECRET', 'TICKETS_CHECKIN_TOKEN',
    ...['events', 'payments', 'tickets', 'notifications'].map(n => n.toUpperCase() + '_ORDERS_TOKEN'),
    ...backends.filter(n => n !== 'notifications').map(n => n.toUpperCase() + '_DB_PASSWORD')];
  if (!existsSync(path)) writeFileSync(path, JSON.stringify(Object.fromEntries(keys.map(k => [k, randomBytes(32).toString('hex')])), null, 2), { mode: 0o600, flag: 'wx' });
  const secrets = JSON.parse(readFileSync(path, 'utf8'));
  if (keys.some(k => !/^[a-f0-9]{64}$/.test(secrets[k] ?? ''))) throw new Error('Secretos Docker incompletos o invalidos. Conserva secrets.json y revisa su contenido localmente.');
  const save = (name, values) => writeFileSync(resolve(local, name + '.env'), Object.entries(values).map(([k,v]) => `${k}=${v}`).join('\n') + '\n', { mode: 0o600 });
  save('postgres', { POSTGRES_USER: 'entradasya', POSTGRES_DB: 'postgres', POSTGRES_PASSWORD: secrets.POSTGRES_PASSWORD });
  for (const name of backends) {
    const values = { HOST: '0.0.0.0', PORT: port(name), LOG_LEVEL: 'info' };
    if (name !== 'notifications') values.MIGRATE_ON_START = '1';
    if (name === 'auth') values.SEED_DEMO_AUTH = '1';
    if (name !== 'notifications') values.DATABASE_URL = `postgresql://${name}_app:${secrets[name.toUpperCase() + '_DB_PASSWORD']}@postgres:5432/${name}_db`;
    if (['auth', 'events', 'orders', 'tickets', 'checkin'].includes(name)) values.JWT_SECRET = secrets.JWT_SECRET;
    if (['events', 'payments', 'tickets', 'notifications'].includes(name)) values[name.toUpperCase() + '_ORDERS_TOKEN'] = secrets[name.toUpperCase() + '_ORDERS_TOKEN'];
    if (name === 'events') values.EVENTS_IMAGES_DIR = '/data/images';
    if (name === 'tickets') values.TICKETS_PDF_DIR = '/data/pdf';
    if (['tickets', 'checkin'].includes(name)) values.TICKETS_CHECKIN_TOKEN = secrets.TICKETS_CHECKIN_TOKEN;
    if (name === 'checkin') Object.assign(values, { TICKETS_URL: 'http://tickets:3005', HTTP_TIMEOUT_MS: 3000 });
    if (name === 'orders') {
      values.HTTP_TIMEOUT_MS = 3000;
      for (const target of ['events', 'payments', 'tickets', 'notifications']) {
        values[target.toUpperCase() + '_URL'] = `http://${target}:${port(target)}`;
        values[target.toUpperCase() + '_ORDERS_TOKEN'] = secrets[target.toUpperCase() + '_ORDERS_TOKEN'];
      }
    }
    if (name === 'notifications') Object.assign(values, { SMTP_HOST: 'mailpit', SMTP_PORT: 1025, SMTP_FROM: 'entradasya@example.test', SMTP_TIMEOUT_MS: 2000, WEB_BASE_URL: webUrl });
    save(name, values);
  }
  return secrets;
}

async function healthy(name) {
  const end = Date.now() + 120000;
  while (Date.now() < end) {
    const state = inspect(name)?.State;
    if (state?.Health?.Status === 'healthy') return;
    if (state && !state.Running) throw new Error(`${container(name)} se detuvo. Consulta docker logs ${container(name)}.`);
    await delay(200);
  }
  throw new Error(`Sin salud: ${container(name)}. Consulta docker logs ${container(name)}.`);
}

function ensure(name, tag, options = [], args = []) {
  let current = inspect(name);
  if (current) {
    assertOwned(current);
    const desired = docker(['image', 'inspect', tag, '--format', '{{.Id}}'], { capture: true, optional: true });
    if (desired && (current.Image !== desired || current.Config.Image !== tag)) {
      if (current.State.Running) docker(['stop', container(name)]);
      docker(['rm', container(name)]);
      current = undefined;
    }
  }
  if (current) {
    if (!current.State.Running) docker(['start', container(name)]);
    return;
  }
  // Las imagenes propias se construyen aqui; no se buscan en Docker Hub.
  const hardened = services.includes(name) ? [
    '--pull=never', '--read-only', '--cap-drop=ALL', '--security-opt', 'no-new-privileges',
    '--tmpfs', '/tmp:rw,noexec,nosuid,size=32m,mode=1777', '--pids-limit', '128',
    '--memory', name === 'web' ? '64m' : name === 'events' ? '512m' : '256m', '--cpus', '1',
  ] : [];
  docker(['run', ...hardened, '-d', '--name', container(name), '--label', label,
    '--network', prefix, '--network-alias', name, ...options, tag, ...args]);
}

async function support() {
  const secrets = prepare();
  for (const [name, source] of Object.entries(supportImages)) {
    if (docker(['image', 'inspect', image(name)], { capture: true, optional: true }) === undefined) {
      if (docker(['image', 'inspect', source], { capture: true, optional: true }) === undefined) docker(['pull', source]);
      docker(['tag', source, image(name)]);
    }
  }
  if (docker(['network', 'inspect', prefix], { capture: true, optional: true }) === undefined) {
    docker(['network', 'create', '--label', label, prefix]);
  }
  ensure('postgres', image('postgres'), [
    '--env-file', resolve(local, 'postgres.env'), '--mount', `type=volume,src=${prefix}-postgres,dst=/var/lib/postgresql/data`,
    '--health-cmd', 'pg_isready -h 127.0.0.1 -U entradasya -d postgres', '--health-interval', '3s', '--health-retries', '20',
  ]);
  await healthy('postgres');
  const sql = backends.filter(n => n !== 'notifications').map(n => `SELECT 'CREATE ROLE ${n}_app LOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='${n}_app') \\gexec
ALTER ROLE ${n}_app WITH PASSWORD '${secrets[n.toUpperCase() + '_DB_PASSWORD']}' NOSUPERUSER NOCREATEDB NOCREATEROLE;
SELECT 'CREATE DATABASE ${n}_db OWNER ${n}_app' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname='${n}_db') \\gexec
REVOKE CONNECT ON DATABASE ${n}_db FROM PUBLIC;`).join('\n');
  docker(['exec', '-i', container('postgres'), 'psql', '-X', '-q', '-U', 'entradasya', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], { input: sql + '\n' });
  ensure('mailpit', image('mailpit'), [
    ...(staging ? [] : ['-p', '127.0.0.1:18025:8025']), '--mount', `type=volume,src=${prefix}-mailpit,dst=/data`,
    '-e', 'MP_DATABASE=/data/mailpit.db', '-e', 'MP_DISABLE_VERSION_CHECK=true',
  ]);
}

async function runService(name) {
  if (!services.includes(name)) throw new Error('Servicio desconocido: ' + name);
  if (name === 'web') {
    for (const target of ['auth', 'events', 'orders', 'tickets', 'checkin']) await healthy(target);
    const options = ['-p', staging ? '127.0.0.1:28080:8080' : '127.0.0.1:18080:8080'];
    if (staging) {
      const config = readFileSync(resolve(root, 'web/nginx.docker.conf'), 'utf8').replace('server {',
        'server {\n    # Staging publico para escaneo pasivo: impedir mutaciones.\n    if ($request_method !~ ^(GET|HEAD|OPTIONS)$) { return 405; }');
      const path = resolve(local, 'nginx.readonly.conf');
      writeFileSync(path, config);
      options.push('--mount', `type=bind,src=${path},dst=/etc/nginx/default.conf,readonly`);
    }
    ensure(name, image(name), options);
  } else {
    const options = ['--env-file', resolve(local, name + '.env'), ...(staging ? [] : ['-p', `127.0.0.1:${10000 + port(name)}:${port(name)}`])];
    if (name === 'events') options.push('--mount', `type=volume,src=${prefix}-images,dst=/data/images`);
    if (name === 'tickets') options.push('--mount', `type=volume,src=${prefix}-pdf,dst=/data/pdf`);
    ensure(name, image(name), options);
  }
  await healthy(name);
  console.log(`OK ${name}: ${image(name)}`);
}

function status() {
  docker(['ps', '-a', '--filter', `label=${label}`, '--format', 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}']);
  docker(['image', 'ls', '--filter', staging ? 'reference=eya-scan-*' : 'reference=eya-win-*:local', '--format', 'table {{.Repository}}\t{{.Tag}}\t{{.ID}}\t{{.Size}}']);
}

async function main() {
  const [command = 'status', name] = process.argv.slice(2);
  if (command === 'prepare') { prepare(); console.log('Entornos privados preparados en .local/docker/.'); return; }
  docker(['info', '--format', '{{.ServerVersion}}'], { capture: true });
  if (command === 'build') {
    const targets = name ? [name] : services;
    for (const target of targets) buildImage(target);
  } else if (command === 'support') await support();
  else if (command === 'start') {
    ensureImages(services);
    await support();
    await Promise.all(backends.map(runService));
    await runService('web');
    // Consultar solo el identificador del organizador en el PostgreSQL local administrado
    // por este lanzador. El servicio events conserva acceso unicamente a su propia base.
    const organizerId = docker(['exec', container('postgres'), 'psql', '-X', '-A', '-t',
      '-U', 'entradasya', '-d', 'auth_db', '-v', 'ON_ERROR_STOP=1', '-c',
      "SELECT id FROM users WHERE email = 'organizador@example.test' AND role = 'organizador'"], { capture: true });
    if (!organizerId) throw new Error('No existe el organizador de demostracion; revisar el seed de auth.');
    docker(['exec', '-e', `WEB_BASE_URL=${webUrl}`, '-e', `SEED_ORGANIZER_ID=${organizerId}`,
      container('events'), 'node', 'docker/seed-events.mjs']);
    console.log(`Aplicacion: ${webUrl}` + (staging ? '\nStaging aislado; solo GET/HEAD/OPTIONS publicos.' : '\nMailpit: http://localhost:18025'));
    status();
  } else if (command === 'run') { ensureImages([name]); await support(); await runService(name); }
  else if (command === 'stop') {
    for (const target of [...(staging ? ['tunnel'] : []), ...services, 'mailpit', 'postgres']) {
      const current = inspect(target);
      if (current) { assertOwned(current); if (current.State.Running) docker(['stop', container(target)]); }
    }
    console.log('Contenedores detenidos. Imagenes, volumenes y datos conservados.');
  } else if (command === 'status') status();
  else throw new Error('Uso: node scripts/docker-local.mjs [prepare|build [servicio]|support|start|run servicio|stop|status]');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
