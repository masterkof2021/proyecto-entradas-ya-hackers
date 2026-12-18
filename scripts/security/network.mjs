import { setTimeout as delay } from 'node:timers/promises';

// Solo GET de verificaciones publicas. Reintentar transporte, nunca resultados
// HTTP, cabeceras o revision. Cada intento valida TLS y rechaza redirecciones.
export async function fetchVerified(target, { fetcher = fetch, wait = delay, attempts = 5 } = {}) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fetcher(target, { redirect: 'error', signal: AbortSignal.timeout(15000), headers: { 'Cache-Control': 'no-cache' } });
    } catch (error) {
      if (!(error instanceof TypeError) && error.name !== 'TimeoutError') throw error;
      if (attempt === attempts) throw new Error(`${new URL(target).pathname}: ${error.message} (${error.cause?.code ?? error.name})`, { cause: error });
      await wait(attempt * 1000);
    }
  }
}
