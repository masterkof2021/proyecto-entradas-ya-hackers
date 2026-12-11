# Correccion de los hallazgos de Grype

Revision: 11 de diciembre de 2026. Referencia anterior: [pipeline del commit 36747a8](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48711959397).

## Actualizacion real de las bibliotecas

Los siete backends compartian Alpine 3.23.8, Node 24 y las bibliotecas sqlite-libs 3.53.4-r0, nghttp2-libs 1.69.0-r0 y ada-libs 3.3.0-r0. Grype reportaba las mismas trece coincidencias en cada uno: cuatro High, ocho Medium y una Low.

La etapa `runtime-files` de auth, events, orders, payments, tickets, notifications y checkin pasa a Alpine 3.24 fijado por digest `sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf`. No se mezclan repositorios de distintas versiones de Alpine. Se conserva Node.js 24 y la imagen final scratch sin shell ni gestor de paquetes.

| Componente | Version anterior | Version verificada en la nueva base |
| --- | --- | --- |
| Node.js | 24 de Alpine 3.23 | 24.24.0-r0 |
| sqlite-libs | 3.53.4-r0 | 3.54.1-r0 |
| nghttp2-libs | 1.69.0-r0 | 1.70.0-r0 |
| ada-libs | 3.3.0-r0 | 4.0.0-r0 |

Los Dockerfiles exigen SQLite >=3.54.1-r0 y nghttp2 >=1.70.0-r0, ademas de `nodejs~24`. Conservan `apk upgrade` y los metadatos de los paquetes efectivamente copiados al rootfs para que los escaneres puedan identificarlos.

La actualizacion de SQLite supera el limite `<3.54.0` que Grype reportaba para CVE-2026-119371 a CVE-2026-119379 y CVE-2026-119591. La de nghttp2 supera el limite `<=1.69.0` reportado para CVE-2026-58055. No se han agregado excepciones para estas vulnerabilidades.

Referencias: [notas de SQLite 3.54.1](https://www.sqlite.org/releaselog/3_54_1.html), [estado oficial de CVE de SQLite](https://sqlite.org/cves.html), [aviso de nghttp2 CVE-2026-58055](https://access.redhat.com/security/cve/CVE-2026-58055). Las versiones disponibles de Alpine se comprobaron ejecutando `apk policy` en la base oficial; un parche posterior puede producir versiones mas nuevas.

## Dos coincidencias no aplicables

`security/grype.yaml` contiene solo las dos reglas siguientes. Cada regla exige que coincidan CVE, namespace `nvd:cpe`, tipo APK, nombre del paquete y version exacta. No hay exclusiones de paquetes completos, de severidades ni de vulnerabilidades sin parche. El umbral sigue siendo `--fail-on negligible`.

### CVE-2024-9410: identidad de producto incorrecta

El [aviso original de Tenable](https://www.tenable.com/security/research/tra-2024-41) y [NVD](https://nvd.nist.gov/vuln/detail/CVE-2024-9410) describen un SSRF en el componente Sentry de **Ada.cx**. El paquete [ada-libs de Alpine](https://pkgs.alpinelinux.org/package/v3.23/main/x86_64/ada-libs) es la biblioteca C++ de analisis de URL **ada-url**, usada por Node.js. Son productos distintos.

El informe previo muestra que `apk-matcher` usa `cpe:2.3:a:ada:ada` y compara 3.3.0 con una fecha limite de Ada.cx, 2024-10-01. Esa coincidencia por nombre no identifica una vulnerabilidad de ada-url. La regla actual solo cubre `ada-libs` **4.0.0-r0**, version verificada en el runtime actualizado; no cubre otro paquete ni otras CVE.

### CVE-2026-119586: codigo de CLI ausente

La [tabla oficial de SQLite](https://sqlite.org/cves.html) aclara que esta CVE **no es un fallo del core de la biblioteca SQLite**. Afecta el uso de `.recover` en la CLI y la posterior ejecucion de su salida en otra instancia de la CLI sin `--safe`.

El runtime del proyecto copia `/usr/bin/node`, sus bibliotecas compartidas y los certificados. No instala ni copia el ejecutable `sqlite3`, ni una shell. La presencia de `libsqlite3.so` por si sola no incluye el codigo de la CLI. Se agregaron comprobaciones al constructor del rootfs y una verificacion dentro de cada imagen backend para impedir que la excepcion dependa solo de esta descripcion.

La regla solo cubre `sqlite-libs` **3.54.1-r0** y esa CVE concreta. No permite usar una version anterior de SQLite ni omite los otros diez hallazgos de SQLite. Si cambia el contenido del rootfs o se agrega la CLI, esta justificacion deja de ser valida y debe retirarse la regla.

## Evidencia y control continuo

- Grype recibe la configuracion explicitamente mediante `--config /config/grype.yaml`, montada en solo lectura. No depende del directorio de trabajo del contenedor.
- El JSON conserva las coincidencias excluidas en `ignoredMatches`, con la regla y motivo aplicados. No se borran del inventario ni se reescribe el informe.
- `docker/minimal-rootfs.sh` falla si se introduce sqlite3 o una shell en las rutas controladas.
- `scripts/security/verify-runtime.mjs` se ejecuta dentro de cada backend en GitHub Actions: verifica Node 24, las versiones minimas, el inventario APK, la ausencia de CLI/shell y funciones basicas del runtime. En events tambien carga el addon Sharp y genera una imagen WebP para comprobar compatibilidad con la nueva base.
- Para revalidar una excepcion, consultar el aviso original, identidad/version del paquete y `ignoredMatches`. Una version distinta no queda cubierta automaticamente por estas reglas. La siguiente revision de las excepciones corresponde a cualquier cambio de paquete, rootfs o escaner; revision periodica prevista antes del 11 de marzo de 2027. Esta fecha es documental, no una tarea programada.

La [CI de entrega](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48776013155) aprobo Grype en las ocho imagenes. Aprobar CI del PR no equivale a ejecutar proveedores externos: CyberLens aprobo por separado sobre la revision desplegada, mientras Tenable sigue pendiente de activacion y credenciales. El [informe de entrega](informe-entrega-seguridad.md) distingue esas evidencias y revisiones.
