// Ejecutar dentro de cada imagen backend con /usr/bin/node.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

assert.equal(process.versions.node.split('.')[0], '24', 'Se conserva Node.js 24');
const installed = readFileSync('/lib/apk/db/installed', 'utf8');
const packages = new Map(installed.split(/\n\n+/).map(record => [
  /^P:(.+)$/m.exec(record)?.[1], /^V:(.+)$/m.exec(record)?.[1],
]));
function requireVersion(name, minimum) {
  const version = packages.get(name);
  assert.ok(version, `Falta inventario del paquete ${name}`);
  const parts = version.split('-')[0].split('.').map(Number);
  const floor = minimum.split('.').map(Number);
  const difference = parts.map((value, i) => value - (floor[i] ?? 0)).find(value => value !== 0) ?? 0;
  assert.ok(difference >= 0, `${name}: ${version} es anterior a ${minimum}`);
}
requireVersion('sqlite-libs', '3.54.1');
requireVersion('nghttp2-libs', '1.70.0');
requireVersion('ada-libs', '4.0.0');
for (const file of ['/usr/bin/sqlite3', '/usr/bin/sqlite', '/bin/sqlite3', '/bin/sh', '/usr/bin/sh', '/bin/bash']) {
  assert.equal(existsSync(file), false, `Herramienta no permitida: ${file}`);
}
assert.equal(createHash('sha256').update('runtime').digest('hex').length, 64);
assert.equal(new URL('https://example.test/entradas').pathname, '/entradas');
// El addon nativo de events se compila sobre Alpine 3.23 y debe cargar en el runtime 3.24.
if (existsSync('/app/node_modules/sharp/package.json')) {
  const require = createRequire('/app/package.json');
  const sharp = require('sharp');
  const image = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#ffffff' } }).webp().toBuffer();
  assert.equal(image.subarray(0, 4).toString(), 'RIFF');
}
console.log(JSON.stringify({ node: process.versions.node, sqlite: packages.get('sqlite-libs'), nghttp2: packages.get('nghttp2-libs'), ada: packages.get('ada-libs'), cliAbsent: true, runtime: 'passed' }));
