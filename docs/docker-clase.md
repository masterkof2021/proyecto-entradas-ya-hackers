# Ocho imagenes Docker para clase

Las imagenes actuales estan optimizadas mediante bundles por servicio y un runtime minimo sin shell. El [informe de optimizacion](optimizacion-docker.md) contiene los tamanos, los tiempos, las pruebas y el analisis de vulnerabilidades de la version actual. El comando de arranque mantiene los puertos de esta guia.

La [evidencia de verificacion](evidencia-docker.md) registra las imagenes construidas y las pruebas realizadas.

## Entrega

Se mantiene la aplicacion local basada en [borysinho/cao-entradas-ya-v1](https://github.com/borysinho/cao-entradas-ya-v1). Se contrasto tambien la estructura de los repositorios `cao-s1-web` a `cao-s8-checkin` del [perfil del docente](https://github.com/borysinho/). Cada servicio tiene un Dockerfile y una imagen propia, con etiqueta `local`.

Se revisaron los subtitulos automaticos del [video, desde 1:49:30 a 2:47:00](https://www.youtube.com/watch?v=QvE4LrWNtXY&t=6570s). Al final del tramo, el docente pide una imagen funcional por servicio, su Dockerfile y poder ejecutar un contenedor en clase. Indica trabajar sin Docker Compose. Esta entrega usa `docker build`, `docker run`, una red y volumenes Docker.

| Servicio | Dockerfile | Imagen | Puerto interno | Puerto local |
| --- | --- | --- | --- | --- |
| web | `web/Dockerfile` | `eya-win-web:local` | 8080 | 18080 |
| auth | `services/auth/Dockerfile` | `eya-win-auth:local` | 3001 | 13001 |
| events | `services/events/Dockerfile` | `eya-win-events:local` | 3002 | 13002 |
| orders | `services/orders/Dockerfile` | `eya-win-orders:local` | 3003 | 13003 |
| payments | `services/payments/Dockerfile` | `eya-win-payments:local` | 3004 | 13004 |
| tickets | `services/tickets/Dockerfile` | `eya-win-tickets:local` | 3005 | 13005 |
| notifications | `services/notifications/Dockerfile` | `eya-win-notifications:local` | 3006 | 13006 |
| checkin | `services/checkin/Dockerfile` | `eya-win-checkin:local` | 3007 | 13007 |

PostgreSQL y Mailpit son dos contenedores adicionales de apoyo, con imagenes publicadas por sus proyectos. No sustituyen las ocho imagenes propias. PostgreSQL conserva seis bases y usuarios independientes. Notifications no tiene base de datos. La web no guarda datos.

Los nombres siguen `docker-conceptos.md`, `docker-windows.md` y el paquete `EntradasYa-Docker-Windows.zip`: imagen `eya-win-SERVICIO:local`, contenedor `eya-win-SERVICIO`. Los apoyos usan `eya-win-postgres:local` (alias de `postgres:16-bookworm`) y `eya-win-mailpit:local` (alias de `axllent/mailpit:v1.33.1`). En total hay diez imagenes `:local`: ocho de la aplicacion y dos de apoyo. Se conservan la red bridge, los puertos y los volumenes existentes.

Para comprobar exactamente las ocho imagenes de la tarea desde PowerShell:

```powershell
$servicios = 'web','auth','events','orders','payments','tickets','notifications','checkin'
foreach ($servicio in $servicios) {
  docker image inspect "eya-win-${servicio}:local" --format '{{index .RepoTags 0}} | {{.Id}} | {{.Size}} bytes'
  if ($LASTEXITCODE -ne 0) { throw "Falta la imagen de $servicio" }
}
```

### Migracion de una instalacion con los nombres anteriores

La migracion ya se aplico en este equipo el 4 de diciembre de 2026. Estos comandos son para otra instalacion que todavia tenga las etiquetas anteriores; un clon nuevo solo necesita `start`:

```powershell
node scripts/migrate-docker-names.mjs
node scripts/docker-local.mjs start
node scripts/migrate-docker-names.mjs --verify
node scripts/verify-docker.mjs
# Solo continuar si las verificaciones terminaron correctamente:
node scripts/migrate-docker-names.mjs --cleanup
```

El registro privado `.local/docker/naming-migration.json` guarda los identificadores y montajes originales. La comprobacion compara esos datos con los contenedores nuevos. La limpieza retira las etiquetas antiguas del proyecto; las versiones de comparacion permanecen como `eya-win-SERVICIO:baseline` y los prototipos como `:optimized`. Los volumenes conservan sus nombres anteriores para reutilizar los datos.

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
docker build -f web/Dockerfile -t eya-win-web:local .
docker build -f services/auth/Dockerfile -t eya-win-auth:local .
docker build -f services/events/Dockerfile -t eya-win-events:local .
docker build -f services/orders/Dockerfile -t eya-win-orders:local .
docker build -f services/payments/Dockerfile -t eya-win-payments:local .
docker build -f services/tickets/Dockerfile -t eya-win-tickets:local .
docker build -f services/notifications/Dockerfile -t eya-win-notifications:local .
docker build -f services/checkin/Dockerfile -t eya-win-checkin:local .
```

El equivalente abreviado es `node scripts/docker-local.mjs build`. Para reconstruir solo auth: `node scripts/docker-local.mjs build auth`.

Comprobar las imagenes y sus capas:

```powershell
docker image ls --filter "reference=eya-win-*:local"
docker image inspect eya-win-auth:local
docker history eya-win-auth:local
```

Las imagenes permanecen en Docker Desktop. GitHub guarda los Dockerfiles y scripts para reproducirlas; las imagenes no son archivos del repositorio Git.

## Ejecutar un contenedor delante de la clase

Con el conjunto principal iniciado, se puede crear un contenedor nuevo a partir de cualquiera de las ocho imagenes, usando otro nombre y puerto para la demostracion. No hace falta volver a construir. Por ejemplo:

```powershell
docker run --rm -d --name eya-win-auth-demo --network entradasya-hackers --env-file .local/docker/auth.env -p 127.0.0.1:14001:3001 eya-win-auth:local
docker ps --filter "name=eya-win-auth-demo"
curl.exe http://localhost:14001/health
docker logs eya-win-auth-demo
docker stop eya-win-auth-demo
```

La respuesta de salud esperada es `{"status":"ok"}`. `--rm` elimina este contenedor de demostracion al detenerlo; la imagen queda disponible. El backend usa la base del entorno Docker local. El ejemplo no modifica las compras del entorno anterior de Ubuntu.

Ejemplos equivalentes para las otras siete imagenes, con el conjunto principal activo para proporcionar sus dependencias:

```powershell
docker run --rm -d --name eya-win-web-demo --network entradasya-hackers -p 127.0.0.1:18081:8080 eya-win-web:local
docker run --rm -d --name eya-win-events-demo --network entradasya-hackers --env-file .local/docker/events.env --mount type=volume,src=entradasya-hackers-images,dst=/data/images -p 127.0.0.1:14002:3002 eya-win-events:local
docker run --rm -d --name eya-win-orders-demo --network entradasya-hackers --env-file .local/docker/orders.env -p 127.0.0.1:14003:3003 eya-win-orders:local
docker run --rm -d --name eya-win-payments-demo --network entradasya-hackers --env-file .local/docker/payments.env -p 127.0.0.1:14004:3004 eya-win-payments:local
docker run --rm -d --name eya-win-tickets-demo --network entradasya-hackers --env-file .local/docker/tickets.env --mount type=volume,src=entradasya-hackers-pdf,dst=/data/pdf -p 127.0.0.1:14005:3005 eya-win-tickets:local
docker run --rm -d --name eya-win-notifications-demo --network entradasya-hackers --env-file .local/docker/notifications.env -p 127.0.0.1:14006:3006 eya-win-notifications:local
docker run --rm -d --name eya-win-checkin-demo --network entradasya-hackers --env-file .local/docker/checkin.env -p 127.0.0.1:14007:3007 eya-win-checkin:local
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

Si se necesita, guardar las ocho imagenes en un archivo local con `docker save -o .local/entradasya-imagenes-local.tar eya-win-web:local eya-win-auth:local eya-win-events:local eya-win-orders:local eya-win-payments:local eya-win-tickets:local eya-win-notifications:local eya-win-checkin:local`. En el otro equipo: `docker load -i entradasya-imagenes-local.tar`. Debe tener Docker en modo Linux, el repositorio y las imagenes de apoyo disponibles. El archivo de imagenes no incluye bases ni compras.

## Si algo falla

Si aparece `pull access denied for eya-win-auth`, falta la imagen local: no es necesario iniciar sesion en Docker Hub. Las imagenes propias no estan publicadas alli. El lanzador actualizado las construye automaticamente. Tambien se pueden preparar manualmente con `node scripts/docker-local.mjs build` y luego `node scripts/docker-local.mjs start`. Un clon de GitHub contiene los Dockerfiles; las imagenes deben construirse o importarse en cada motor Docker.

`docker info` debe mostrar el motor disponible. Si no, iniciar Docker Desktop. Usar `docker logs eya-win-NOMBRE` para ver un servicio. Si un puerto ya esta ocupado, detener solo el proceso o contenedor identificado que lo usa, o cambiar su publicacion al crearlo. El lanzador no elimina contenedores ajenos, redes ni volumenes globalmente.

Las imagenes ya construidas se ejecutan sin Internet. Una instalacion nueva necesita descargar las imagenes base, PostgreSQL, Mailpit y paquetes npm durante su preparacion.
