# Ocho imagenes Docker para clase

Las imagenes actuales estan optimizadas mediante bundles por servicio y un runtime minimo sin shell. El [informe de optimizacion](optimizacion-docker.md) contiene los tamanos, los tiempos, las pruebas y el analisis de vulnerabilidades de la version actual. El comando de arranque mantiene los puertos de esta guia.

La [evidencia de verificacion](evidencia-docker.md) registra las imagenes construidas y las pruebas realizadas.

## Entrega

Se mantiene la aplicacion local basada en [borysinho/cao-entradas-ya-v1](https://github.com/borysinho/cao-entradas-ya-v1). Se contrasto tambien la estructura de los repositorios `cao-s1-web` a `cao-s8-checkin` del [perfil del docente](https://github.com/borysinho/). Cada servicio tiene un Dockerfile y una imagen propia, con etiqueta `v1`.

Se revisaron los subtitulos automaticos del [video, desde 1:49:30 a 2:47:00](https://www.youtube.com/watch?v=QvE4LrWNtXY&t=6570s). Al final del tramo, el docente pide una imagen funcional por servicio, su Dockerfile y poder ejecutar un contenedor en clase. Indica trabajar sin Docker Compose. Esta entrega usa `docker build`, `docker run`, una red y volumenes Docker.

| Servicio | Dockerfile | Imagen | Puerto interno | Puerto local |
| --- | --- | --- | --- | --- |
| web | `web/Dockerfile` | `entradasya-hackers/web:v1` | 8080 | 18080 |
| auth | `services/auth/Dockerfile` | `entradasya-hackers/auth:v1` | 3001 | 13001 |
| events | `services/events/Dockerfile` | `entradasya-hackers/events:v1` | 3002 | 13002 |
| orders | `services/orders/Dockerfile` | `entradasya-hackers/orders:v1` | 3003 | 13003 |
| payments | `services/payments/Dockerfile` | `entradasya-hackers/payments:v1` | 3004 | 13004 |
| tickets | `services/tickets/Dockerfile` | `entradasya-hackers/tickets:v1` | 3005 | 13005 |
| notifications | `services/notifications/Dockerfile` | `entradasya-hackers/notifications:v1` | 3006 | 13006 |
| checkin | `services/checkin/Dockerfile` | `entradasya-hackers/checkin:v1` | 3007 | 13007 |

PostgreSQL y Mailpit son dos contenedores adicionales de apoyo, con imagenes publicadas por sus proyectos. No sustituyen las ocho imagenes propias. PostgreSQL conserva seis bases y usuarios independientes. Notifications no tiene base de datos. La web no guarda datos.

## Arranque diario en Windows

Abrir Docker Desktop y esperar a que el motor Linux este disponible. Desde PowerShell en la raiz del proyecto:

```powershell
node scripts/docker-local.mjs start
```

O hacer doble clic en `INICIAR-DOCKER.cmd`. Si faltan imagenes propias en el motor Docker seleccionado, el lanzador las construye desde sus Dockerfiles antes de arrancar. Esta primera construccion necesita Internet. En los siguientes arranques reutiliza las imagenes existentes sin instalar paquetes ni compilar de nuevo. Las migraciones se aplican dentro de cada backend antes de iniciar su servidor. Auth prepara las cuentas de prueba. El lanzador espera la salud de los ocho servicios y carga nueve eventos de demostracion de forma repetible.

- Web: http://localhost:18080
- Correos de prueba: http://localhost:18025
- Salud de auth, por ejemplo: http://localhost:13001/health

Los puertos Docker son distintos de los usados por la instalacion anterior en Ubuntu. Los backends y PostgreSQL se encuentran por nombres DNS de la red `entradasya-hackers`; `localhost` dentro de un contenedor solo designa ese contenedor.

```powershell
node scripts/docker-local.mjs status
node scripts/verify-docker.mjs
node scripts/docker-local.mjs stop
```

`DETENER-DOCKER.cmd` tambien detiene el conjunto. Las imagenes, contenedores detenidos y volumenes se conservan. Un nuevo `start` los vuelve a iniciar. Si una imagen se reconstruyo, el lanzador reemplaza solo el contenedor propio que usa una version anterior y conserva sus volumenes.

## Construir las ocho imagenes

Todos los comandos se ejecutan desde la raiz del repositorio. El punto final es el contexto de construccion: se necesita acceder al `package-lock.json`, `shared/`, al contrato OpenAPI y a los scripts comunes.

```powershell
docker build -f web/Dockerfile -t entradasya-hackers/web:v1 .
docker build -f services/auth/Dockerfile -t entradasya-hackers/auth:v1 .
docker build -f services/events/Dockerfile -t entradasya-hackers/events:v1 .
docker build -f services/orders/Dockerfile -t entradasya-hackers/orders:v1 .
docker build -f services/payments/Dockerfile -t entradasya-hackers/payments:v1 .
docker build -f services/tickets/Dockerfile -t entradasya-hackers/tickets:v1 .
docker build -f services/notifications/Dockerfile -t entradasya-hackers/notifications:v1 .
docker build -f services/checkin/Dockerfile -t entradasya-hackers/checkin:v1 .
```

El equivalente abreviado es `node scripts/docker-local.mjs build`. Para reconstruir solo auth: `node scripts/docker-local.mjs build auth`.

Comprobar las imagenes y sus capas:

```powershell
docker image ls --filter "reference=entradasya-hackers/*:v1"
docker image inspect entradasya-hackers/auth:v1
docker history entradasya-hackers/auth:v1
```

Las imagenes permanecen en Docker Desktop. GitHub guarda los Dockerfiles y scripts para reproducirlas; las imagenes no son archivos del repositorio Git.

## Ejecutar un contenedor delante de la clase

Con el conjunto principal iniciado, se puede crear un contenedor nuevo a partir de cualquiera de las ocho imagenes, usando otro nombre y puerto para la demostracion. No hace falta volver a construir. Por ejemplo:

```powershell
docker run --rm -d --name entradasya-demo-auth --network entradasya-hackers --env-file .local/docker/auth.env -p 127.0.0.1:14001:3001 entradasya-hackers/auth:v1
docker ps --filter "name=entradasya-demo-auth"
curl.exe http://localhost:14001/health
docker logs entradasya-demo-auth
docker stop entradasya-demo-auth
```

La respuesta de salud esperada es `{"status":"ok"}`. `--rm` elimina este contenedor de demostracion al detenerlo; la imagen queda disponible. El backend usa la base del entorno Docker local. El ejemplo no modifica las compras del entorno anterior de Ubuntu.

Ejemplos equivalentes para las otras siete imagenes, con el conjunto principal activo para proporcionar sus dependencias:

```powershell
docker run --rm -d --name entradasya-demo-web --network entradasya-hackers -p 127.0.0.1:18081:8080 entradasya-hackers/web:v1
docker run --rm -d --name entradasya-demo-events --network entradasya-hackers --env-file .local/docker/events.env --mount type=volume,src=entradasya-hackers-images,dst=/data/images -p 127.0.0.1:14002:3002 entradasya-hackers/events:v1
docker run --rm -d --name entradasya-demo-orders --network entradasya-hackers --env-file .local/docker/orders.env -p 127.0.0.1:14003:3003 entradasya-hackers/orders:v1
docker run --rm -d --name entradasya-demo-payments --network entradasya-hackers --env-file .local/docker/payments.env -p 127.0.0.1:14004:3004 entradasya-hackers/payments:v1
docker run --rm -d --name entradasya-demo-tickets --network entradasya-hackers --env-file .local/docker/tickets.env --mount type=volume,src=entradasya-hackers-pdf,dst=/data/pdf -p 127.0.0.1:14005:3005 entradasya-hackers/tickets:v1
docker run --rm -d --name entradasya-demo-notifications --network entradasya-hackers --env-file .local/docker/notifications.env -p 127.0.0.1:14006:3006 entradasya-hackers/notifications:v1
docker run --rm -d --name entradasya-demo-checkin --network entradasya-hackers --env-file .local/docker/checkin.env -p 127.0.0.1:14007:3007 entradasya-hackers/checkin:v1
```

Para consultar salud usar `/health` en cada puerto; para la web abrir http://localhost:18081. Detener cada demostracion con `docker stop entradasya-demo-NOMBRE`. Estos ejemplos reutilizan las bases y los volumenes Docker del conjunto principal.

Para preparar solo la infraestructura y los entornos: `node scripts/docker-local.mjs support`. Para iniciar un servicio principal individual: `node scripts/docker-local.mjs run auth`. La web necesita que auth, events, orders, tickets y checkin esten saludables.

## Datos y configuracion

El lanzador genera credenciales aleatorias en `.local/docker/`; los archivos `.env` se suministran al crear cada contenedor. No estan copiados en las imagenes ni en Git. Conserva `secrets.json` junto con los volumenes para reutilizar las mismas credenciales.

Volumenes: `entradasya-hackers-postgres` (bases), `entradasya-hackers-pdf` (entradas PDF), `entradasya-hackers-images` (portadas subidas), `entradasya-hackers-mailpit` (correos). `stop` conserva todos estos datos. Los eventos, cuentas y compras Docker son un entorno independiente del despliegue anterior en Ubuntu.

Las cuentas de demostracion son `organizador@example.test` y `portero@example.test`, ambas con contrasena `demo-entradasya`. Crear el cliente desde la web. Para pago simulado usar `1234`; `0000` se rechaza.

## Explicacion breve para exponer

`FROM` selecciona la imagen base; `WORKDIR` define la carpeta de trabajo; `COPY` incorpora archivos; `RUN` instala o compila durante la construccion. `USER` selecciona un usuario sin privilegios. `EXPOSE` documenta el puerto interno; la publicacion hacia Windows se hace con `docker run -p PUERTO_LOCAL:PUERTO_INTERNO`. `ENTRYPOINT` y `CMD` definen el arranque del contenedor. `HEALTHCHECK` verifica si puede atender solicitudes.

Cada Dockerfile utiliza etapas de compilacion, preparacion del runtime e imagen final `FROM scratch`. La web contiene Nginx y React compilado. Cada backend contiene Node.js minimo y un bundle ESM minificado con validadores OpenAPI precompilados. Solo events incluye sharp nativo y solo tickets los datos de fuentes PDF. No se copian el compilador TypeScript, npm ni una shell. `.dockerignore` y las copias especificas reducen el contexto y las capas. El lanzador de la demo habilita explicitamente las migraciones al arrancar y las cuentas ficticias; un despliegue real debe usar configuracion y secretos propios, como detalla el informe.

## Llevar las imagenes a otro equipo sin reconstruir

Si se necesita, guardar las ocho imagenes en un archivo local con `docker save -o .local/entradasya-imagenes-v1.tar entradasya-hackers/web:v1 entradasya-hackers/auth:v1 entradasya-hackers/events:v1 entradasya-hackers/orders:v1 entradasya-hackers/payments:v1 entradasya-hackers/tickets:v1 entradasya-hackers/notifications:v1 entradasya-hackers/checkin:v1`. En el otro equipo: `docker load -i entradasya-imagenes-v1.tar`. Debe tener Docker en modo Linux, el repositorio y las imagenes de apoyo disponibles. El archivo de imagenes no incluye bases ni compras.

## Si algo falla

Si aparece `pull access denied for entradasya-hackers/auth`, falta la imagen local: no es necesario iniciar sesion en Docker Hub. Las imagenes propias no estan publicadas alli. El lanzador actualizado las construye automaticamente. Tambien se pueden preparar manualmente con `node scripts/docker-local.mjs build` y luego `node scripts/docker-local.mjs start`. Un clon de GitHub contiene los Dockerfiles; las imagenes deben construirse o importarse en cada motor Docker.

`docker info` debe mostrar el motor disponible. Si no, iniciar Docker Desktop. Usar `docker logs entradasya-hackers-NOMBRE` para ver un servicio. Si un puerto ya esta ocupado, detener solo el proceso o contenedor identificado que lo usa, o cambiar su publicacion al crearlo. El lanzador no elimina contenedores ajenos, redes ni volumenes globalmente.

Las imagenes ya construidas se ejecutan sin Internet. Una instalacion nueva necesita descargar las imagenes base, PostgreSQL, Mailpit y paquetes npm durante su preparacion.
