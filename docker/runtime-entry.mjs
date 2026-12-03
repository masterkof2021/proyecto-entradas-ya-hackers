import { constants } from 'node:fs';
import { access, stat } from 'node:fs/promises';
import { mount } from '#service';
import { seed } from '#seed';
import { serviceName as name, migrations } from '#runtime-config';
import { createApi, logger } from '../shared/api.ts';
import { env, positiveInteger } from '../shared/config.ts';
import { connect, transaction } from '../shared/db.ts';
import { createSmtp } from '../shared/smtp.ts';

const log = logger(name, env('LOG_LEVEL'));
const pool = name === 'notifications' ? undefined : connect();
const command = process.argv[2] ?? 'start';
const versions = migrations.map(m => m.version);

async function migrate() {
  if (!pool) return;
  await transaction(pool, async db => {
    await db.query('SELECT pg_advisory_xact_lock(101)');
    await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY)');
    const { rows } = await db.query('SELECT version FROM schema_migrations');
    const applied = new Set(rows.map(r => r.version));
    for (const item of migrations) {
      if (applied.has(item.version)) continue;
      await db.query(item.sql);
      await db.query('INSERT INTO schema_migrations (version) VALUES ($1)', [item.version]);
      log('info', 'Migracion aplicada.', { version: item.version });
    }
  });
}

async function main() {
  if (!['start', 'migrate', 'seed'].includes(command)) throw new Error('Usa start, migrate o seed.');
  if (command === 'migrate') { await migrate(); return; }
  if (command === 'seed') {
    if (name !== 'auth') throw new Error('El seed de usuarios solo corresponde a auth.');
    await seed(pool); return;
  }
  // En produccion las migraciones se ejecutan como trabajo previo al despliegue.
  // La demo local las habilita explicitamente para conservar su arranque sencillo.
  if (process.env.MIGRATE_ON_START === '1') await migrate();
  if (name === 'auth' && process.env.SEED_DEMO_AUTH === '1') await seed(pool);
  const smtp = name === 'notifications' ? createSmtp() : undefined;
  const api = createApi(log);
  async function readiness() {
    if (pool) {
      const result = await pool.query('SELECT version FROM schema_migrations WHERE version=ANY($1::text[])', [versions]);
      if (result.rowCount !== versions.length) throw new Error('Migracion pendiente.');
    }
    for (const variable of name === 'tickets' ? ['TICKETS_PDF_DIR'] : name === 'events' ? ['EVENTS_IMAGES_DIR'] : []) {
      const dir = env(variable);
      if (!(await stat(dir)).isDirectory()) throw new Error('Directorio requerido.');
      await access(dir, constants.R_OK | constants.W_OK | constants.X_OK);
    }
    if (smtp) await smtp.verify();
  }
  api.route('getHealth', {}, async (_req, res) => {
    try { await readiness(); res.json({ status: 'ok' }); }
    catch { res.status(503).json({ status: 'unavailable' }); }
  });
  pool?.on('error', () => log('warn', 'Conexion PostgreSQL interrumpida.'));
  mount(api, { pool, smtp, log });
  await readiness();
  const server = api.finish().listen(positiveInteger('PORT'), env('HOST'), () => {
    console.log(JSON.stringify({ date:new Date().toISOString(), level:'info', service:name,
      message:'Servidor iniciado.', startupMs:Math.round(performance.now()) }));
  });
  for (const signal of ['SIGTERM','SIGINT']) process.once(signal, () => {
    const timeout = setTimeout(() => process.exit(1), 10000).unref();
    server.close(async () => { await pool?.end(); clearTimeout(timeout); });
    server.closeIdleConnections();
  });
}

try { await main(); }
catch (error) { log('error', error.message); process.exitCode=1; await pool?.end(); }
finally { if (command !== 'start') await pool?.end(); }
