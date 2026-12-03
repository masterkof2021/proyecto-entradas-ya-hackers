# Evidencia de imagenes y contenedores

Verificado el 3 de diciembre de 2026 en Docker Desktop, motor Linux 29.9.3, arquitectura amd64.

| Servicio | Etiqueta | ID local de imagen | Tamano aproximado | Usuario | Salud |
| --- | --- | --- | --- | --- | --- |
| web | `entradasya-hackers/web:v1` | `cf3ff1f30e91` | 65.7 MB | nginx | healthy |
| auth | `entradasya-hackers/auth:v1` | `0c89e94a59b8` | 287 MB | node | healthy |
| events | `entradasya-hackers/events:v1` | `3adf0d2b21a3` | 287 MB | node | healthy |
| orders | `entradasya-hackers/orders:v1` | `487774997875` | 287 MB | node | healthy |
| payments | `entradasya-hackers/payments:v1` | `9c4f4ba78a27` | 287 MB | node | healthy |
| tickets | `entradasya-hackers/tickets:v1` | `e1e364ff5153` | 287 MB | node | healthy |
| notifications | `entradasya-hackers/notifications:v1` | `c346b966880a` | 287 MB | node | healthy |
| checkin | `entradasya-hackers/checkin:v1` | `6d91c1dfd70b` | 287 MB | node | healthy |

Los backends comparten capas de Node.js y dependencias; la suma de sus tamanos aparentes no representa el espacio exclusivo de cada imagen. PostgreSQL y Mailpit son apoyos adicionales con volumenes propios.

## Verificacion realizada

`node scripts/verify-docker.mjs` termino correctamente y comprobo las ocho imagenes y que sus ocho contenedores ejecutan esas mismas imagenes, con usuario sin privilegios y salud HTTP 200 desde Windows.

Se verificaron Nginx sirviendo React, rutas internas bloqueadas, registro e inicio de sesion, roles, creacion y publicacion de un evento temporal, compra con pago aprobado, idempotencia de la compra, descarga de PDF con imagen QR, correo de confirmacion en Mailpit, primer ingreso admitido y segundo ingreso rechazado. Un pago `0000` devolvio HTTP 422 y libero el cupo reservado. El evento temporal se cancelo al finalizar. Los nueve eventos de demostracion quedan disponibles.

La prueba obtiene el codigo de la entrada de prueba dentro del servicio tickets para ejercitar checkin; no depende de una camara fisica. La salida JSON y el PDF de prueba se guardan en `.local/docker/`, excluidos de Git. Para una demostracion manual, usar el codigo impreso al pie del PDF o permitir la camara en la pantalla del portero.

Tambien se ejecuto el comando individual `docker run` de auth de la guia: el contenedor nuevo `entradasya-demo-auth` respondio `{"status":"ok"}` en el puerto 14001. Se detuvo y elimino ese contenedor temporal; su imagen permanece disponible.

Se completo un ciclo `stop` y `start` del conjunto: los ocho servicios volvieron a estar saludables y se conservaron los nueve eventos publicados y los ingresos registrados durante las pruebas.

## Incidencias resueltas

Docker Desktop estaba detenido; se inicio el motor Linux. La imagen Nginx usa `/run/nginx.pid` de forma predeterminada; se ajusto su PID a `/tmp/nginx/nginx.pid` para ejecutar como `nginx` sin privilegios. Los servicios usan nombres DNS de la red Docker y escuchan en `0.0.0.0` dentro de su contenedor.

No se copiaron los datos ni credenciales de la instalacion previa en Ubuntu. El entorno Docker usa bases y volumenes independientes.
