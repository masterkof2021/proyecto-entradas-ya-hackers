# EntradasYa: informe de seguridad y pipelines

**Módulo 3 | Entrega del 11 de diciembre de 2026**

**Estado: CI y CyberLens aprobados; Tenable pendiente de activación.**

## 1. Objetivo y alcance

La tarea consiste en agregar tres escáneres distintos de los vistos en clase, integrar CyberLens y Tenable en sus pipelines y detener la cadena de ejecución ante errores o hallazgos de seguridad. Se trabajó sobre un frontend y siete backends: auth, events, orders, payments, tickets, notifications y checkin.

El proyecto y sus cambios se presentan en el [repositorio EntradasYa](https://github.com/masterkof2021/proyecto-entradas-ya-hackers) y el [PR #1](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/pull/1), rama `security/escaneos-cyberlens-tenable`. El PR permanece en borrador y no se ha fusionado a main.

Se tomó como contexto el [video de clase, desde 01:05:20](https://www.youtube.com/watch?v=bIBmGsUOFzk&t=3920s), hasta 02:33:40, y el [repositorio de referencia](https://github.com/moira-lozano/entradas-ya-docker). Para CyberLens se utilizó CyberLens AI, con autorización del solicitante, un proveedor distinto del dominio cyberlens.com inicialmente indicado.

| Requisito | Implementación | Estado y evidencia |
| --- | --- | --- |
| Tres escáneres adicionales | Checkov, OSV-Scanner y TruffleHog | Aprobados en CI; E1 |
| Escaneo de código y secretos | Semgrep y Gitleaks, junto a los tres extras | Aprobados en CI; E1 |
| Escaneo de imágenes | Trivy, Grype y Dockle en ocho imágenes | Aprobados; dos excepciones precisas de Grype; E1 |
| CyberLens | Escaneo real de staging HTTPS | 100/100 y cero vulnerabilidades; E3 |
| Tenable | Acción oficial y workflow manual preparados | Activación del proveedor pendiente; E4 y E5 |
| Detener ante hallazgos | Dependencias de jobs, códigos de salida y Security gate | Pruebas de bloqueo verificadas; E1, E2 y E5 |

**Resultado de la entrega:** se demuestra la ejecución de los tres extras, los controles de código e imágenes y CyberLens. El requisito de ejecución real de Tenable sigue abierto; la preparación técnica no se presenta como un escaneo aprobado.

**Revisiones verificadas:** CI en `97c7e874e922a9d6139317c40012d9732966fd92`; staging y CyberLens en `dcb2aea666e2a60535f836b5b647b0acc78e24ff`. Los cambios posteriores son de preparación de Tenable o documentación; no se atribuye el DAST a otra revisión.

<!-- pagebreak -->

## 2. Pipelines y pruebas de bloqueo

El [workflow principal](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/blob/97c7e874e922a9d6139317c40012d9732966fd92/.github/workflows/security.yml) organiza la cadena: compilación y pruebas, análisis de código, construcción y análisis de imágenes, proveedores externos en main y control final. Las imágenes solo se procesan si las etapas previas aprueban. Un fallo impide los pasos dependientes; los jobs independientes pueden terminar para conservar evidencia.

En los PR se ejecutan los controles sin credenciales externas. Tenable y CyberLens se omiten expresamente en ese evento. CyberLens se verificó en un workflow independiente. Por tanto, la CI aprobada del PR no equivale a una ejecución completa de proveedores en main.

| Escáner de código | Alcance | Resultado observado en E1 |
| --- | --- | --- |
| Checkov - extra 1 | Ocho Dockerfiles | 673 comprobaciones aprobadas; 0 fallidas y 0 omitidas |
| OSV-Scanner - extra 2 | Dependencias del lockfile | 0 resultados de vulnerabilidades; salida 0 |
| TruffleHog - extra 3 | Historial Git | 0 hallazgos; salida 0 |
| Gitleaks | Historial Git | 0 hallazgos; salida 0 |
| Semgrep | Código y scripts | 0 hallazgos y 0 errores; salida 0 |

En E1 también aprobaron typecheck, build del frontend, diez pruebas unitarias y las muestras sintéticas de bloqueo. Las muestras detectaron un Dockerfile inseguro con Checkov (salida 1), una dependencia vulnerable con OSV (salida 1) y un token ficticio con TruffleHog (salida 183). Son pruebas controladas del bloqueo, separadas de los resultados del proyecto.

| Imagen | CVE de Trivy | Matches activos de Grype | Excepciones de Grype | Dockle FATAL / WARN |
| --- | --- | --- | --- | --- |
| web | 0 | 0 | 0 | 0 / 0 |
| auth | 0 | 0 | 2 | 0 / 0 |
| events | 0 | 0 | 2 | 0 / 0 |
| orders | 0 | 0 | 2 | 0 / 0 |
| payments | 0 | 0 | 2 | 0 / 0 |
| tickets | 0 | 0 | 2 | 0 / 0 |
| notifications | 0 | 0 | 2 | 0 / 0 |
| checkin | 0 | 0 | 2 | 0 / 0 |

Cada imagen presenta además un INFO y un SKIP de Dockle, que no bloquean bajo el umbral configurado. Estos resultados corresponden a las bases y al alcance de la ejecución; no certifican ausencia de vulnerabilidades futuras.

**Bloqueo demostrado con el proveedor:** el primer CyberLens terminó con hallazgos y el job falló (E2). El preflight de Tenable falló por token ausente y no arrancó la matriz (E5). El control final de CI exige éxito y rechaza fallos, cancelaciones u omisiones inesperadas. Para impedir también el merge, GitHub debe exigir Security gate mediante protección de rama; no se acredita esa configuración en esta entrega.

<!-- pagebreak -->

## 3. Hallazgos de código e imágenes corregidos

### Semgrep: autenticación por HTTP en el seed

La regla `typescript.react.security.react-insecure-request.react-insecure-request` detectó una petición sin cifrar en `docker/seed-events.mjs`. El seed efectuaba un login HTTP para obtener el organizador.

Se eliminó esa autenticación: el lanzador obtiene el UUID mediante PostgreSQL local y lo entrega como `SEED_ORGANIZER_ID`. El seed valida el UUID y ya no envía contraseñas por HTTP. No se desactivó la regla de Semgrep. La corrección está en el [commit 36747a8](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/commit/36747a8); E1 confirma cero hallazgos de Semgrep.

### Grype: actualización de los siete backends

El análisis anterior reportó las mismas trece coincidencias por backend: cuatro High, ocho Medium y una Low. Se actualizó la base común a Alpine 3.24, fijada por digest, manteniendo Node 24 y el rootfs final mínimo sin shell ni gestor de paquetes.

| Biblioteca | Versión anterior | Versión verificada tras la corrección |
| --- | --- | --- |
| sqlite-libs | 3.53.4-r0 | 3.54.1-r0 |
| nghttp2-libs | 1.69.0-r0 | 1.70.0-r0 |
| ada-libs | 3.3.0-r0 | 4.0.0-r0 |
| Node.js | Rama 24 en Alpine 3.23 | 24.24.0-r0 |

Las actualizaciones resuelven las coincidencias de SQLite y nghttp2 aplicables a las versiones anteriores. La corrección está en el [commit 617cdff](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/commit/617cdff). La CI verifica las versiones mínimas y funciones del runtime dentro de cada backend; events comprueba además el addon Sharp.

### Dos coincidencias no aplicables, conservadas en el informe

| CVE | Motivo documentado | Excepción limitada |
| --- | --- | --- |
| CVE-2024-9410 | Identidad incorrecta: afecta Ada.cx Sentry, no la biblioteca ada-url de Node | Solo ada-libs 4.0.0-r0 |
| CVE-2026-119586 | Afecta la CLI SQLite y .recover; el runtime no contiene sqlite3 ni shell | Solo sqlite-libs 3.54.1-r0 |

Las reglas de `security/grype.yaml` exigen CVE, namespace, tipo APK, paquete y versión exactos. No se excluyen paquetes completos. Grype conserva estas coincidencias en `ignoredMatches`; la tabla de resultados distingue matches activos y excepciones. La construcción y CI comprueban la ausencia de CLI y shell. Un cambio de versión o rootfs obliga a revisar la justificación.

La explicación y fuentes originales están en la [documentación de Grype](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/blob/97c7e874e922a9d6139317c40012d9732966fd92/docs/grype-remediacion.md). Estas excepciones no se trasladan automáticamente a Tenable.

<!-- pagebreak -->

## 4. CyberLens AI: seis hallazgos resueltos

El primer escaneo real obtuvo 82/100 y seis hallazgos: uno alto, uno medio y cuatro bajos. El job se bloqueó por esos resultados (E2). Se corrigió Nginx y se repitió el análisis sobre el staging actualizado (E3).

| Hallazgo inicial | Corrección aplicada | Resultado posterior |
| --- | --- | --- |
| HSTS ausente - alta | Strict-Transport-Security: max-age=63072000 | Aprobado |
| X-Frame-Options ausente - media | DENY, conservando CSP frame-ancestors 'none' | Aprobado |
| Referrer-Policy ausente - baja | strict-origin-when-cross-origin | Aprobado |
| Permissions-Policy ausente - baja | Cámara del propio origen; micrófono, ubicación y pagos deshabilitados | Aprobado |
| Divulgación Server: nginx - baja | Módulo oficial headers-more; eliminación de Server | Aprobado |
| Cache-Control ausente - baja | no-store y eliminación de políticas contradictorias del upstream | Aprobado |

Las cabeceras se aplican también a respuestas de error. Se conserva la cámara del propio origen porque el portero utiliza el lector QR. No se añaden preload ni includeSubDomains sobre un dominio temporal de terceros. No se agregaron excepciones a CyberLens.

**Resultado real verificado en E3:** estado completed, puntuación **100/100**, **cero vulnerabilidades**, **19 comprobaciones HTTP aprobadas y cero fallidas**. Las ocho comprobaciones pasivas de exposición de base de datos también figuran aprobadas. Scan ID: `9bc2b93f-ab68-432e-b63e-a5e6a6a18549`.

**Trazabilidad del despliegue:** SHA `dcb2aea666e2a60535f836b5b647b0acc78e24ff`, comprobado por HTTPS y coincidente en las etiquetas OCI de las ocho imágenes. La URL evaluada fue `https://6c8e901b22dd58.app.lhr.life`. Es una referencia histórica: el túnel puede rotar o caducar. No se necesita que esa URL siga activa para consultar el informe del escaneo.

El staging utiliza datos sintéticos, bloquea escrituras públicas y mantiene internos PostgreSQL y los backends. Antes de consumir un escaneo, el pipeline confirma el SHA y las cabeceras en seis rutas HTTP. Un intento se detuvo por HTTP 502 del túnel antes de crear el escaneo; se renovó el acceso y E3 aprobó.

**Límites de interpretación:** el primer informe enumeró 20 pruebas y el segundo 19. El campo superior total_tests contó hallazgos (6 y 0), por lo que el cliente contrasta las pruebas enumeradas y sus conteos. El escaneo gratuito es externo y pasivo: no evalúa la base con credenciales. El proveedor no pudo inspeccionar el detalle del certificado en su runtime, aunque lo marcó aprobado. El resultado no constituye una auditoría integral.

La [consulta de cuota E6](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48771466334) posterior confirmó 2 de 5 escaneos usados y 3 disponibles, sin crear otro análisis. Es una medición de esa fecha, no una promesa de saldo futuro.

<!-- pagebreak -->

## 5. Tenable: pendiente de activación del proveedor

**Estado declarado:** el solicitante informó que envió la solicitud de acceso. Al cierre de este informe no se dispone de cuenta habilitada, token CI/CD ni escaneos reales de Tenable. No se incluye un correo de aprobación ni se afirma disponer de licencia.

Se requiere Tenable One Cloud Exposure, antes Cloud Security, con Container Image Scanning. La integración utiliza la acción oficial, fijada por commit. El workflow manual permite validar configuración o ejecutar las ocho imágenes, con un máximo de dos jobs simultáneos. Un hallazgo LOW o superior, un error o la falta de informe impiden aprobar. La preparación sin credenciales pasó en E4.

**Evidencia negativa E5:** el preflight falló con el mensaje de ausencia de TENABLE_API_TOKEN. La matriz de imágenes quedó omitida. Este fallo es esperado y demuestra que no se certifica un análisis inexistente; no demuestra autenticación ni detección de vulnerabilidades por Tenable.

Para completar el requisito:

1. Recibir la activación y confirmar licencia, región y disponibilidad de ocho escaneos.
2. Crear la integración GitHub Actions en la consola de Tenable.
3. Guardar TENABLE_API_TOKEN como secret de repositorio y TENABLE_API_URL como variable con el origen regional oficial. No incluir valores en este informe ni en Git.
4. Ejecutar el preflight y, después, los ocho escaneos reales; corregir los hallazgos y adjuntar los informes finales.

Las instrucciones y comandos están en la [guía de preparación de Tenable](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/blob/97c7e874e922a9d6139317c40012d9732966fd92/docs/tenable-preparacion.md). El escaneo de imágenes no depende del túnel HTTPS de staging.

<!-- pagebreak -->

## 6. Índice de evidencias para la presentación

Los enlaces abren las ejecuciones y sus jobs. Los artifacts JSON tienen retención de siete días y pueden requerir acceso al repositorio. Se conserva además un resumen verificable, con hashes SHA-256 de los archivos descargados, en `docs/evidencias-entrega-seguridad.json`.

| ID | Evidencia enlazada | Resultado |
| --- | --- | --- |
| E1 | [CI de código y ocho imágenes - 48776013155](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48776013155) | SUCCESS; Security gate aprobado en contexto PR |
| E2 | [Primer CyberLens - 48724197522](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48724197522) | FAILURE por seis hallazgos; 82/100 |
| E3 | [CyberLens corregido - 48771228675](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48771228675) | SUCCESS; 100/100; cero vulnerabilidades |
| E4 | [Preparación Tenable - 48775999467](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48775999467) | SUCCESS; pruebas sin proveedor |
| E5 | [Preflight Tenable - 48776033939](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48776033939) | FAILURE esperado; token ausente; cero escaneos |
| E6 | [Autenticación y cuota CyberLens - 48771466334](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48771466334) | SUCCESS; GET /quota; sin escaneo |

**Orden sugerido para exponer:** mostrar E1 y los tres extras; explicar la corrección de Semgrep y las dos excepciones precisas de Grype; comparar E2 con E3; cerrar mostrando E4 y E5 y declarando Tenable pendiente.

**Alcance de la entrega:** Hadolint queda como diagnóstico local por incompatibilidad del parser con HEALTHCHECK --start-interval; Docker Scout no se integró. No se afirma que esos dos controles hayan aprobado. El requisito de Tenable solo se cerrará con la ejecución real y sus resultados. Hasta entonces, esta entrega documenta lo ejecutado, las correcciones verificadas y el pendiente externo.
