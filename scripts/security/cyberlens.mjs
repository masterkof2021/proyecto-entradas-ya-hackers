import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const fail = message => { throw new Error(message); };
const required = (env, name) => env[name]?.trim() || fail(`Falta configurar ${name}.`);
const count = (value, field) => Number.isSafeInteger(value) && value >= 0 ? value : fail(`Respuesta incompleta: ${field}.`);

export function validateResult(data, scanId, target) {
  if (data?.status !== 'completed' || data.scan_id !== scanId || data.url !== target) fail('Resultado de CyberLens no corresponde al escaneo solicitado.');
  const summary = data.summary;
  if (!summary) fail('CyberLens no devolvio el resumen de pruebas.');
  let totalTests = count(summary.total_tests, 'total_tests');
  // La respuesta real del proveedor puede contar hallazgos en summary.total_tests.
  // Verificar las pruebas enumeradas y sus conteos en vez de confundir cero hallazgos con cero pruebas.
  if (data.headers_analysis) {
    const { tests, summary: checks } = data.headers_analysis;
    if (!Array.isArray(tests) || tests.some(test => typeof test.passed !== 'boolean') || !checks) fail('Informe de pruebas HTTP incompleto.');
    totalTests = count(checks.total, 'headers_analysis.total');
    const passed = count(checks.passed, 'headers_analysis.passed');
    const failed = count(checks.failed, 'headers_analysis.failed');
    if (totalTests !== tests.length || passed + failed !== totalTests || failed !== tests.filter(test => !test.passed).length) fail('Conteos HTTP inconsistentes.');
    if (failed > 0) fail('CyberLens encontro comprobaciones HTTP fallidas.');
  }
  if (totalTests === 0) fail('CyberLens no ejecuto pruebas.');
  const vulnerabilities = count(summary.vulnerabilities_found, 'vulnerabilities_found');
  for (const level of ['critical', 'high', 'medium', 'low']) {
    if (count(summary[level], level) > 0) fail(`CyberLens encontro vulnerabilidades ${level}.`);
  }
  if (vulnerabilities > 0) fail(`CyberLens encontro ${vulnerabilities} vulnerabilidades.`);
  if (!Array.isArray(data.vulnerabilities)) fail('CyberLens no devolvio el detalle de vulnerabilidades.');
  // No aceptar discrepancias entre el resumen y el detalle ni resultados inconclusos.
  if (data.vulnerabilities.length > 0) fail('CyberLens devolvio hallazgos en el detalle.');
  if (summary.inconclusive > 0 || data.inconclusive === true) fail('CyberLens devolvio pruebas inconclusas.');
  return { scanId, status: 'passed', tests: totalTests, vulnerabilities: 0 };
}

export async function scanCyberlens(env = process.env, options = {}) {
  const fetcher = options.fetcher ?? fetch;
  const sleep = options.sleep ?? (ms => new Promise(r => setTimeout(r, ms)));
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? 20 * 60 * 1000;
  const save = options.save ?? (async result => {
    const dir = resolve('.local/security/external');
    await mkdir(dir, { recursive: true });
    await writeFile(resolve(dir, 'cyberlens.json'), JSON.stringify(result, null, 2) + '\n');
  });
  const key = required(env, 'CYBERLENS_API_KEY');
  const base = new URL(required(env, 'CYBERLENS_API_BASE_URL'));
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash) fail('CYBERLENS_API_BASE_URL debe ser HTTPS sin credenciales ni parametros.');
  const target = required(env, 'SECURITY_TARGET_URL');
  const url = new URL(target);
  if (url.protocol !== 'https:' || url.username || url.password) fail('SECURITY_TARGET_URL debe ser la URL HTTPS del entorno de pruebas.');
  if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) fail('El escaner remoto no puede acceder a localhost.');
  const revision = required(env, 'EXPECTED_REVISION');
  if (required(env, 'SECURITY_STAGING_REVISION') !== revision) fail('El entorno de pruebas no esta declarado en la revision que se quiere verificar.');
  const deadline = now() + timeoutMs;
  const request = async (path, method = 'GET', body) => {
    const remaining = deadline - now();
    if (remaining <= 0) fail('Tiempo de espera de CyberLens agotado.');
    const response = await fetcher(base.href.replace(/\/$/, '') + path, {
      method, redirect: 'error', signal: AbortSignal.timeout(Math.min(30000, remaining)),
      headers: { 'X-API-Key': key, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) fail(`CyberLens rechazo la solicitud (HTTP ${response.status}). Revisar clave, cuota y dominio autorizado.`);
    const json = await response.json();
    if (json.success !== true || !json.data) fail('CyberLens devolvio una respuesta invalida.');
    return json.data;
  };
  const launch = await request('/scan', 'POST', { url: target });
  const scanId = launch.scan_id;
  if (typeof scanId !== 'string' || !scanId.trim()) fail('CyberLens no devolvio scan_id.');
  console.log(JSON.stringify({ provider: 'CyberLens AI', scanId, revision, status: 'started' }));
  if (now() + 35000 >= deadline) fail('Tiempo de espera de CyberLens agotado.');
  await sleep(35000);
  // Construir la ruta desde el ID. No seguir poll_url recibido de terceros con la API key.
  for (;;) {
    const result = await request(`/scan/${encodeURIComponent(scanId)}`);
    if (result.status === 'completed') {
      // El informe se guarda antes de aplicar el bloqueo, tambien si hay hallazgos.
      await save({ provider: 'CyberLens AI', revision, target, receivedAt: new Date().toISOString(), result });
      return validateResult(result, scanId, target);
    }
    if (!['pending', 'queued', 'running', 'processing', 'scanning'].includes(result.status)) fail('CyberLens fallo o devolvio un estado desconocido.');
    if (now() + 35000 >= deadline) fail('Tiempo de espera de CyberLens agotado.');
    // Respeta 2 solicitudes/minuto del plan gratuito.
    await sleep(35000);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  try { console.log(JSON.stringify(await scanCyberlens())); }
  catch (error) { console.error(`BLOQUEADO: ${error.message}`); process.exitCode = 1; }
}
