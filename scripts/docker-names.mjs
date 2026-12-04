// La red y los volumenes conservan sus nombres para reutilizar los datos existentes.
export const imageName = (service, tag = 'local') => `eya-win-${service}:${tag}`;
export const containerName = service => `eya-win-${service}`;
export const supportImages = { postgres: 'postgres:16-bookworm', mailpit: 'axllent/mailpit:v1.33.1' };
