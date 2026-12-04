# Evidencia inicial de imagenes y contenedores

Este registro corresponde a la version previa a la optimizacion. La evidencia y medidas de las imagenes actuales estan en [optimizacion-docker.md](optimizacion-docker.md) y [mediciones-optimizacion.json](mediciones-optimizacion.json).

Las etiquetas de esta tabla son historicas. Desde el 4 de diciembre de 2026 las imagenes activas se llaman `eya-win-SERVICIO:local` y los contenedores `eya-win-SERVICIO`; ver los comandos actuales en [docker-clase.md](docker-clase.md).

Verificado el 3 de diciembre de 2026 en Docker Desktop, motor Linux 29.9.3, arquitectura amd64.

| Servicio | Etiqueta | ID local de imagen | Tamano aproximado | Usuario | Salud |
| --- | --- | --- | --- | --- | --- |
| web | `entradasya-hackers/web:v1` | `1d99d9be301d` | 99.5 MB | nginx | healthy |
| auth | `entradasya-hackers/auth:v1` | `5a41ae108bb6` | 417 MB | node | healthy |
| events | `entradasya-hackers/events:v1` | `a2a97dfef4af` | 417 MB | node | healthy |
| orders | `entradasya-hackers/orders:v1` | `4800f4df284d` | 417 MB | node | healthy |
| payments | `entradasya-hackers/payments:v1` | `ea8603487805` | 417 MB | node | healthy |
| tickets | `entradasya-hackers/tickets:v1` | `4cb87f179fbe` | 417 MB | node | healthy |
| notifications | `entradasya-hackers/notifications:v1` | `50dde9cd072e` | 417 MB | node | healthy |
| checkin | `entradasya-hackers/checkin:v1` | `db6bb1dc42bd` | 417 MB | node | healthy |

Los backends comparten capas de Node.js y dependencias; la suma de sus tamanos aparentes no representa el espacio exclusivo de cada imagen. PostgreSQL y Mailpit son apoyos adicionales con volumenes propios.

## Verificacion realizada

`node scripts/verify-docker.mjs` termino correctamente y comprobo las ocho imagenes y que sus ocho contenedores ejecutan esas mismas imagenes, con usuario sin privilegios y salud HTTP 200 desde Windows.

Se verificaron Nginx sirviendo React, rutas internas bloqueadas, registro e inicio de sesion, roles, creacion y publicacion de un evento temporal, compra con pago aprobado, idempotencia de la compra, descarga de PDF con imagen QR, correo de confirmacion en Mailpit, primer ingreso admitido y segundo ingreso rechazado. Un pago `0000` devolvio HTTP 422 y libero el cupo reservado. El evento temporal se cancelo al finalizar. Los nueve eventos de demostracion quedan disponibles.

La prueba obtiene el codigo de la entrada de prueba dentro del servicio tickets para ejercitar checkin; no depende de una camara fisica. La salida JSON y el PDF de prueba se guardan en `.local/docker/`, excluidos de Git. Para una demostracion manual, usar el codigo impreso al pie del PDF o permitir la camara en la pantalla del portero.

Tambien se ejecuto el comando individual `docker run` de auth de la guia: el contenedor nuevo `entradasya-demo-auth` respondio `{"status":"ok"}` en el puerto 14001. Se detuvo y elimino ese contenedor temporal; su imagen permanece disponible.

Se completo un ciclo `stop` y `start` del conjunto: los ocho servicios volvieron a estar saludables y se conservaron los nueve eventos publicados y los ingresos registrados durante las pruebas.

## Incidencias resueltas

El motor Docker no tenia ninguna de las ocho imagenes propias. El lanzador actualizado detecto esa situacion, construyo las ocho imagenes desde el codigo y completo el arranque. La verificacion integral volvio a pasar. Un segundo arranque reutilizo las imagenes sin reconstruirlas. Las imagenes propias se ejecutan con `--pull=never` para evitar buscarlas por error en Docker Hub.

Docker Desktop estaba detenido; se inicio el motor Linux. La imagen Nginx usa `/run/nginx.pid` de forma predeterminada; se ajusto su PID a `/tmp/nginx/nginx.pid` para ejecutar como `nginx` sin privilegios. Los servicios usan nombres DNS de la red Docker y escuchan en `0.0.0.0` dentro de su contenedor.

No se copiaron los datos ni credenciales de la instalacion previa en Ubuntu. El entorno Docker usa bases y volumenes independientes.
