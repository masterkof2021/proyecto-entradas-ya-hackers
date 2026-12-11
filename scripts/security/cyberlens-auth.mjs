import { appendFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Esta prueba no importa ni ejecuta el cliente de escaneo. Solo consulta cuota.
const officialBase = 'https://api.cyberlensai.com/functions/v1/public-api-scan';

export async function checkCyberlensAuth(env = process.env, fetcher = fetch) {
  const key = env.CYBERLENS_API_KEY?.trim();
  if (!key) throw new Error('Falta CYBERLENS_API_KEY en security-staging.');
  const base = env.CYBERLENS_API_BASE_URL?.trim().replace(/\/$/, '');
  // No permitir que una variable mal configurada envie la clave a otro destino.
  if (base !== officialBase) throw new Error('CYBERLENS_API_BASE_URL no coincide con el endpoint oficial autorizado.');
  let response;
  try {
    response = await fetcher(`${base}/quota`, {
      method: 'GET', redirect: 'error',
      signal: AbortSignal.timeout(20000),
      headers: { 'X-API-Key': key, Accept: 'application/json' },
    });
  } catch {
    throw new Error('No se pudo consultar CyberLens: fallo de red, redireccion o timeout.');
  }
  if (response.status !== 200) throw new Error(`CyberLens rechazo la prueba de autenticacion (HTTP ${response.status}).`);
  let body;
  try { body = await response.json(); }
  catch { throw new Error('CyberLens no devolvio JSON valido.'); }
  if (body?.success !== true || !body.data || typeof body.data !== 'object') {
    throw new Error('CyberLens no confirmo la consulta de cuota.');
  }
  // No imprimir la respuesta cruda ni cabeceras: solo campos numericos conocidos.
  const quota = {};
  for (const field of ['scans_used', 'scans_limit', 'scans_remaining']) {
    const value = body.data[field];
    if (Number.isSafeInteger(value) && value >= 0) quota[field] = value;
  }
  return { authenticated: true, httpStatus: response.status, method: 'GET', endpoint: '/quota', scanStarted: false, quota };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  try {
    const result = await checkCyberlensAuth();
    console.log(JSON.stringify(result));
    if (process.env.GITHUB_STEP_SUMMARY) {
      await appendFile(process.env.GITHUB_STEP_SUMMARY,
        'CyberLens AI: autenticacion aprobada (HTTP 200). Solo GET /quota; no se inicio ningun escaneo.\n');
    }
  } catch (error) {
    console.error(`BLOQUEADO: ${error.message}`);
    process.exitCode = 1;
  }
}
