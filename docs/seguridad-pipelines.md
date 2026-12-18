# Seguridad de EntradasYa

**Actualizacion del 18 de diciembre de 2026:** para el despliegue AKS el propietario autorizo usar los controles de codigo abierto obligatorios y dejar Tenable/CyberLens opcionales mediante `ENABLE_TENABLE` y `ENABLE_CYBERLENS`. Esta decision reemplaza la obligatoriedad de esos dos proveedores descrita en la entrega historica de este documento; sus integraciones y validaciones se conservan. La verificcion HTTPS/revision y cabeceras sigue siendo obligatoria al desplegar. El modo `AZURE_PUBLISH_ONLY=true` solo publica imagenes para bootstrap TLS y no equivale a despliegue aprobado.

Estado consolidado de entrega: [informe con resultados y enlaces](informe-entrega-seguridad.md) y [evidencias verificadas](evidencias-entrega-seguridad.json). La CI y CyberLens aprobaron; Tenable permanece pendiente de activacion del proveedor.

## Contexto de la tarea

Se revisaron el proyecto local, `masterkof2021/proyecto-entradas-ya-hackers` y los subtitulos del [video de clase, 01:05:20 a 02:33:40](https://www.youtube.com/watch?v=bIBmGsUOFzk&t=3920s). La transcripcion consultada queda localmente en `.local/video-seguridad-tramo.json`, excluida de Git.

La clase trata la cadena codigo → Dockerfile → imagen y el bloqueo antes de publicar. Referencias verificadas en los subtitulos:

- 01:40:24: Hadolint; 01:46:50: Gitleaks; 01:49:58: Semgrep.
- 01:59:58: Trivy; 02:21:17: Grype; 02:25:13: Docker Scout; 02:25:25: Dockle.
- 02:26:16–02:28:48: tres escaneres adicionales, revisar CyberLens/Tenable e integrar los scans en pipelines.
- 02:32:45–02:33:13: revisar codigo, Dockerfile e imagen antes de subirla.

Se consultaron los [workflows de moira-lozano/entradas-ya-docker](https://github.com/moira-lozano/entradas-ya-docker/tree/main/.github/workflows) y su [guia DevSecOps](https://github.com/moira-lozano/entradas-ya-docker/blob/main/docs/DEVSECOPS.md). Esa referencia aporto la accion oficial de Tenable para imagenes. Esta implementacion conserva el monorepo, Docker CLI sin Compose y las ocho imagenes; usa dependencias entre jobs y un control final comun. No copia la opcion de omitir Tenable cuando faltan credenciales.

El usuario confirmo que CyberLens/Tenable son obligatorios y autorizo usar **CyberLens AI** (`cyberlensai.com`), un proveedor distinto del sitio inicialmente enlazado `cyberlens.com`.

## Escaneres y bloqueo

| Herramienta | Procedencia | Alcance | Condicion de fallo |
| --- | --- | --- | --- |
| Gitleaks | Clase | Historial Git completo | Cualquier secreto detectado; salida 1 |
| Semgrep | Clase | Codigo TypeScript/JavaScript/C y scripts, reglas `p/security-audit` | Cualquier hallazgo (`--error`); errores de analisis/configuracion (`--strict`) |
| **Checkov** | **Extra 1** | Los ocho Dockerfiles | Cualquier comprobacion fallida; sin `--soft-fail` |
| **OSV-Scanner** | **Extra 2** | Dependencias de `package-lock.json`, incluidas las de desarrollo | Cualquier vulnerabilidad conocida; salida 1 |
| **TruffleHog** | **Extra 3** | Secretos en el historial Git completo | Cualquier secreto, incluso sin verificar; salida 183 |
| Trivy | Clase | Paquetes del sistema y de aplicacion en cada imagen | Cualquier CVE reportada, incluida UNKNOWN; `--exit-code 1` |
| Grype | Clase | Segunda base de vulnerabilidades para cada imagen | Severidad negligible o superior; errores operativos tambien fallan |
| Dockle | Clase | Configuracion de cada imagen | WARN o FATAL; INFO no bloquea |
| **Tenable Cloud Security** | **Obligatorio** | Cada una de las ocho imagenes construidas en el runner | LOW o superior; errores y credenciales ausentes tambien bloquean |
| **CyberLens AI** | **Obligatorio** | URL HTTPS del entorno de pruebas | Cualquier vulnerabilidad, pruebas vacias/inconclusas, informe incompleto, fallo HTTP, timeout o revision incorrecta |

Las severidades son propias de cada herramienta. Grype aplica unicamente las dos excepciones por CVE/paquete/version justificadas en [la remediacion y sus evidencias](grype-remediacion.md); no se ignoran paquetes completos ni vulnerabilidades sin solucion. No se contactan proveedores para verificar los secretos encontrados por TruffleHog. Su informe local conserva solo detector, estado de verificacion y ubicacion, sin campos Raw/RawV2.

Hadolint esta disponible para diagnostico local, pero **no forma parte del check obligatorio**: la version 2.16.1 rechaza `HEALTHCHECK --start-interval=250ms`, valido en Docker moderno, con DL1000. No se elimina esa opcion del proyecto para acomodar el parser. Checkov valida los ocho Dockerfiles. Docker Scout no se integra: sus controles de imagen quedan cubiertos aqui por Trivy/Grype/Tenable; no se afirma que se haya ejecutado Scout.

## Flujo real

El archivo `.github/workflows/security.yml` se ejecuta en push a `main`, en pull requests y manualmente.

1. `verify` instala dependencias, comprueba tipos, construye el frontend, prueba el control de CyberLens y demuestra el bloqueo de los tres extras con muestras sinteticas.
2. `source` ejecuta cinco jobs independientes: Gitleaks, Semgrep, Checkov, OSV y TruffleHog.
3. Solo si ambas etapas aprueban, `images` construye ocho imagenes, una por job. Verifica el runtime actualizado de los backends y la ausencia de la CLI SQLite; exporta cada imagen y ejecuta Trivy, Grype y Dockle sin montar el socket Docker en esos escaneres.
4. En `main`, cada job de imagen exige configuracion y ejecuta Tenable con la accion oficial. Si un paso falla, no se ejecuta el siguiente paso de analisis de ese job; los jobs independientes pueden terminar para conservar evidencia.
5. Solo despues de aprobar las ocho imagenes, `external` ejecuta CyberLens AI contra el staging configurado.
6. `Security gate` corre incluso cuando hay fallos. Exige exito en todas las etapas pertinentes; un error, cancelacion o salto inesperado produce fallo.

Los PR ejecutan CI sin credenciales externas. No ejecutan Tenable ni CyberLens y no certifican promocion a produccion. El gate de `main` si exige ambos. No hay una etapa de publicacion o despliegue en este proyecto; cualquier futura publicacion debe depender del gate exitoso y usar los artefactos de esa misma revision. Esta ampliacion no publica imagenes ni modifica la proteccion de ramas de la cuenta.

**Importante:** un check fallido solo impide el merge cuando GitHub exige ese check. Para exigir el CI al integrar, configurar un Ruleset o proteccion de `main` que requiera `Security gate`. La aprobacion de un PR no sustituye la validacion externa de `main`.

## Preparar Tenable

Se utiliza **Tenable Cloud Security con Container Image Scanning**, no Nessus Essentials ni la API de Tenable Vulnerability Management. Tener una cuenta de otro producto Tenable no garantiza acceso a esta integracion.

1. Obtener una cuenta/licencia que incluya escaneo de imagenes e integrar GitHub Actions desde la consola del producto.
2. Crear el secret de repositorio `TENABLE_API_TOKEN` en **Settings → Secrets and variables → Actions**.
3. Crear la variable de repositorio `TENABLE_API_URL` con la URL regional exacta facilitada por Tenable. No se presupone que `https://app.tenable.com/` corresponda a todas las cuentas.
4. Antes de fusionar, usar el workflow manual `tenable-scan.yml` en la rama de implementacion: `execute_scans=false` valida configuracion sin autenticar; `true` ejecuta las ocho imagenes. Ver [preparacion y comandos](tenable-preparacion.md). En `main`, el workflow principal sigue exigiendo Tenable y analiza la imagen `eya-win-SERVICIO:ci` construida en ese job.

La accion esta fijada a un commit oficial. [Documentacion y parametros de la accion](https://github.com/tenable/cloud-security-actions/tree/v1/container-image/scan). `fail-on-min-severity: low` es obligatorio: dejarlo vacio puede generar informes sin bloquear.

## Preparar CyberLens AI

La [API documentada de CyberLens AI](https://www.cyberlensai.com/docs/api) permite POST `/scan` y GET `/scan/:scan_id`, autenticados con `X-API-Key`. El cliente crea un escaneo nuevo y consulta exclusivamente ese ID; no acepta un informe historico como evidencia del cambio actual.

Crear el environment de GitHub **security-staging** y configurar:

| Tipo | Nombre | Valor |
| --- | --- | --- |
| Secret | `CYBERLENS_API_KEY` | Clave de la cuenta CyberLens AI |
| Variable | `CYBERLENS_API_BASE_URL` | Base HTTPS real facilitada por la cuenta, sin `/scan` final |
| Variable | `SECURITY_TARGET_URL` | URL HTTPS de EntradasYa accesible desde CyberLens y autorizada para pruebas |
| Variable | `SECURITY_STAGING_REVISION` | SHA completo de la revision desplegada en ese entorno |

El workflow principal compara la revision declarada del staging con `${{ github.sha }}` y `verify-staging.mjs` comprueba tambien por HTTPS el SHA publicado en `/.well-known/entradasya-revision.json`. El workflow independiente de CyberLens hace checkout de la revision realmente desplegada. Las variables se actualizan despues de desplegar y verificar esa revision; no se confunde un commit posterior de documentacion con el codigo evaluado. Una URL `localhost` de este equipo no es accesible para CyberLens.

El cliente espera 35 segundos entre solicitudes para respetar el limite publicado de 2 solicitudes/minuto del plan gratuito. Tiene un limite global de 20 minutos y 30 segundos por solicitud. No sigue redirecciones ni envia la clave a la `poll_url` recibida. Guarda el informe antes de evaluar los hallazgos. Una cuota agotada, un contrato JSON distinto o un escaneo no completado fallan; no equivalen a cero vulnerabilidades.

Los limites, planes y formatos de servicio pueden cambiar. La cuenta CyberLens AI se creo y el secret `CYBERLENS_API_KEY` esta registrado en `security-staging`. El staging y su revision se verificaron y el [segundo escaneo real aprobo con 100/100 y cero vulnerabilidades](cyberlens-remediacion.md). La URL es temporal y puede rotar; debe comprobarse antes de otra ejecucion. Tenable sigue pendiente de activacion y credenciales.

### Prueba de autenticacion sin consumir escaneos

El workflow `cyberlens-auth.yml` consulta una sola vez **GET /quota** usando el secret de `security-staging`. No importa el cliente de escaneo ni hace POST `/scan`; no necesita URL de staging. Se ejecuta manualmente o al cambiar sus archivos en main o en la rama de implementacion `security/escaneos-cyberlens-tenable`. No se dispara desde pull requests.

`scripts/security/cyberlens-auth.mjs` valida el endpoint oficial exacto, impide redirecciones y exige HTTP 200 con confirmacion JSON de exito. Solo imprime el resultado de autenticacion y campos numericos conocidos de cuota; no imprime la clave, cabeceras ni la respuesta completa. Un 401, error de red, timeout, JSON invalido o destino distinto hace fallar el job. Aprobar esta prueba valida el acceso a la API; no demuestra que la aplicacion haya pasado un escaneo.

## Comandos locales

Requisitos: Node.js 24 y Docker Desktop con contenedores Linux. Desde la raiz:

```powershell
npm ci
npm run typecheck
npm run build:web
npm run security:test
npm run security:scan -- checkov
npm run security:scan -- osv
npm run security:scan -- trufflehog
npm run security:scan -- gitleaks
npm run security:scan -- semgrep
npm run security:smoke
```

`security:smoke` demuestra el bloqueo real de los **tres extras** con un Dockerfile inseguro, lodash 4.17.20 vulnerable y un token ficticio aleatorio. Verifica tanto el codigo de salida esperado como la presencia de hallazgos, para no confundir un fallo de red con una deteccion. Las muestras viven en `.local/security/smoke/`, excluidas de Git; no modifica las dependencias del proyecto ni verifica el token en GitHub.

Para escanear una imagen existente con el nuevo runner, exportarla primero:

```powershell
New-Item -ItemType Directory -Force .local/security/auth
docker save --output .local/security/auth/image.tar eya-win-auth:local
npm run security:scan -- trivy auth
npm run security:scan -- grype auth
npm run security:scan -- dockle auth
```

El comando existente `node scripts/scan-docker-local.mjs --update-db` conserva su recorrido offline y sus informes. Ahora devuelve salida 1 si cualquiera de las ocho imagenes contiene CVE reportadas; antes solo informaba los conteos.

## Informes y verificacion

Los informes estan en `.local/security/` y `.local/docker/security/`, excluidos de Git. El workflow conserva solo JSON como artifacts durante siete dias, incluyendo archivos bajo `.local` mediante `include-hidden-files: true`; no sube archivos de imagen TAR. Los informes pueden contener ubicaciones o informacion sensible: restringir su acceso y no hacerlos publicos fuera del repositorio sin revision.

Las pruebas unitarias comprueban rechazo de hallazgos de todas las severidades, resultados incompletos, resultados de otra ejecucion, errores HTTP, estados fallidos, timeout, configuracion ausente y staging desactualizado. Son simulaciones del contrato HTTP; no reemplazan un escaneo real del proveedor.

La evidencia inicial se conserva como registro historico en `docs/evidencia-seguridad.json`. El estado de entrega actualizado esta en `docs/evidencias-entrega-seguridad.json` y el informe de entrega. Se diferencian escaneos reales, muestras sinteticas y verificaciones pendientes; las imagenes historicas no se presentan como reconstrucciones del nuevo commit.

## Correccion del seed Docker (11 de diciembre de 2026)

Se elimino el login HTTP de `docker/seed-events.mjs` que Semgrep detectaba. El lanzador consulta el ID del organizador mediante `docker exec` y `psql` en el PostgreSQL local que ya administra y lo entrega como `SEED_ORGANIZER_ID`. El seed valida el UUID y no envia contrasenas ni realiza peticiones HTTP de autenticacion; events mantiene sus credenciales limitadas a su propia base. No se suprime la regla del escaner.

Se verificaron tipos y compilacion del backend events. Una prueba con PostgreSQL temporal y el seed compilado comprobo el rechazo de IDs ausentes/invalidos, la creacion de nueve eventos y dieciocho sectores, el organizador asignado y la repeticion sin duplicados. Los datos existentes de la aplicacion no se modificaron. Para que el lanzador utilice esta version del seed es necesario reconstruir la imagen events.
