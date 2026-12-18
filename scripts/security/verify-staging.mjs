import { resolve } from 'node:path';
import { fetchVerified } from './network.mjs';

export async function verifyStaging(env = process.env, fetcher = fetch) {
  const revision = env.SECURITY_STAGING_REVISION;
  if (!/^[a-f0-9]{40}$/.test(revision ?? '')) throw new Error('SECURITY_STAGING_REVISION requiere un SHA completo.');
  if (env.EXPECTED_REVISION && env.EXPECTED_REVISION !== revision) throw new Error('La revision esperada no coincide con la declarada en staging.');
  const target = new URL(env.SECURITY_TARGET_URL);
  if (target.protocol !== 'https:' || target.username || target.password || target.search || target.hash) throw new Error('La URL de staging debe ser HTTPS sin credenciales ni parametros.');
  const response = await fetchVerified(new URL('/.well-known/entradasya-revision.json', target), { fetcher });
  if (!response.ok || (await response.json()).revision !== revision) throw new Error('La URL publica no sirve la revision declarada. No iniciar el escaneo.');
  return { revision, target: target.href, deploymentVerified: true };
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  try { console.log(JSON.stringify(await verifyStaging())); }
  catch (error) { console.error(`BLOQUEADO: ${error.message}`); process.exitCode = 1; }
}
