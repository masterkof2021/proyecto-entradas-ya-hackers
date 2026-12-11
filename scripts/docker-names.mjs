// La red y los volumenes conservan sus nombres para reutilizar los datos existentes.
const staging = process.env.ENTRADASYA_DOCKER_PROFILE === 'cyberlens';
const revision = process.env.ENTRADASYA_STAGING_REVISION;
if (staging && !/^[a-f0-9]{40}$/.test(revision ?? '')) throw new Error('Staging requiere ENTRADASYA_STAGING_REVISION con SHA completo.');
const prefix = staging ? 'eya-scan' : 'eya-win';
export const imageName = (service, tag = staging ? revision.slice(0, 12) : 'local') => `${prefix}-${service}:${tag}`;
export const containerName = service => `${prefix}-${service}`;
export const supportImages = { postgres: 'postgres:16-bookworm', mailpit: 'axllent/mailpit:v1.33.1' };
