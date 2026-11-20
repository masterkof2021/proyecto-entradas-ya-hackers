# Bitácora de instalación local - Hackers

Fecha: 20 de noviembre de 2026.

| Componente | Incidencia | Resolución |
| --- | --- | --- |
| Código original | El commit `b51f81d` eliminó `docs/`; los servicios requieren su contrato OpenAPI. | Recuperar la documentación del commit `06a72c6` del mismo repositorio. |
| Windows y WSL | El instalador original rechazaba rutas bajo `/mnt/`. PostgreSQL requiere permisos Linux. | Mantener el código en Windows y los datos privados del proyecto en el directorio personal de Ubuntu. |
| Arranque | Los siete servicios tardan más que la espera original cuando leen dependencias por NTFS. | Ampliar las esperas de arranque y guardar las dependencias generadas en Ubuntu con un enlace desde el código. |
| Pruebas PostgreSQL | `initdb` no estaba en PATH. | Resolver `PG_BIN` con `pg_config --bindir` en el lanzador. |
| Pruebas con Chromium Snap | El navegador tiene un `/tmp` privado y Node.js no encontraba los PDF descargados. | Usar `$HOME/.cache/entradasya-tests` como `TMPDIR` compartido. |
| GitHub | La conexión dentro del sandbox no resolvía github.com y mostraba una credencial inválida. | Comprobar fuera de la restricción de red: sesión válida de `masterkof2021`. Crear el repositorio privado solicitado. |

## Entorno

- Windows con WSL2 y Ubuntu 24.04, usuario de Ubuntu sin privilegios para ejecutar la aplicación.
- Node.js 24.20.0 (versión de `.nvmrc`).
- PostgreSQL 16.15; seis bases con roles independientes y acceso cruzado denegado.
- Nginx 1.24.0 y Mailpit 1.33.1.
- Chromium 158 (Snap) y Poppler para las pruebas de navegador y PDF.
- Dependencias npm instaladas con `npm ci`; auditoría inicial: cero vulnerabilidades.

## Comprobaciones de instalación

- Aplicación y `/health` accesibles desde Windows en `http://localhost:8080`, respuesta 200.
- Mailpit accesible desde Windows en `http://localhost:8025`, respuesta 200.
- Nueve eventos de demostración publicados.
- Cartelera revisada visualmente en Chromium, con las nueve portadas locales.
- TypeScript y compilación web completados durante las verificaciones.
- `bash scripts/presentacion-wsl.sh check`: aprobado. Siete procesos, migraciones en seis bases, 27 operaciones de API, concurrencia y fallos de dependencias.
- Reinicio con dependencias en Ubuntu: aproximadamente seis segundos; datos y nueve eventos conservados.
- `bash scripts/presentacion-wsl.sh browser`: aprobado. Aceptación de interfaz en Chromium a través de Nginx, con Mailpit, descargas PDF y cámara simulada.
- Ambos scripts Bash pasan `bash -n`. El repositorio excluye dependencias, entornos privados y datos generados.
