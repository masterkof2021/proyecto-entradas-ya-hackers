import { resolve } from 'node:path';

// Solo valida configuracion local. No autentica ni consume escaneos del proveedor.
export function validateTenableConfig(env = process.env) {
  if (!env.TENABLE_API_TOKEN?.trim()) throw new Error('Falta TENABLE_API_TOKEN: guardar el token CI/CD como secret de repositorio.');
  let url;
  try { url = new URL(env.TENABLE_API_URL); }
  catch { throw new Error('Falta TENABLE_API_URL o no es una URL valida.'); }
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.tenable.com') || url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('TENABLE_API_URL debe ser el origen HTTPS regional oficial de Tenable, sin credenciales, ruta ni parametros.');
  }
  return { provider: 'Tenable Cloud Exposure', configurationValid: true, authenticationVerified: false, scanStarted: false };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  try { console.log(JSON.stringify(validateTenableConfig())); }
  catch (error) { console.error(`BLOQUEADO: ${error.message}`); process.exitCode = 1; }
}
