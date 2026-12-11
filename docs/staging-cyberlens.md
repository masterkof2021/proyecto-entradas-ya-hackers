# Staging HTTPS para CyberLens AI

Este entorno sirve para un escaneo **pasivo** de la web y endpoints GET. No certifica las operaciones autenticadas o de escritura. Usa ocho imagenes reconstruidas desde un commit, una red Docker separada y bases, archivos, Mailpit y secretos nuevos. El perfil local `eya-win-*` mantiene su configuracion y sus datos.

## Arranque y revision

```powershell
node scripts/security/staging.mjs start
node scripts/security/staging.mjs status
```

Primero guardar los cambios del codigo en Git. El comando toma el SHA completo de HEAD, construye las imagenes faltantes `eya-scan-SERVICIO:SHA12` y exige la etiqueta OCI `org.opencontainers.image.revision` en las ocho imagenes. El frontend incorpora el mismo SHA en `/.well-known/entradasya-revision.json` durante su compilacion, no en un archivo agregado posteriormente.

Solo el frontend se publica en `127.0.0.1:28080`. El tunel oficial Cloudflare, fijado a una version y digest, conecta la web a una URL HTTPS temporal `*.trycloudflare.com`. Los servicios backend, PostgreSQL y Mailpit no publican puertos. El frontend de este perfil rechaza metodos distintos de GET/HEAD/OPTIONS; la API y el codigo de la aplicacion se conservan y la restriccion queda en la configuracion de staging.

El comando espera a confirmar desde la URL HTTPS el SHA, la salud HTTP y el rechazo de escrituras. Actualiza exclusivamente las portadas de los nueve eventos sinteticos en la base separada para que usen la URL publica. Guarda la URL, revision, IDs de imagen y fecha de verificacion en `.local/docker-cyberlens/deployment.json`, excluido de Git.

Cloudflare Quick Tunnels no requiere una cuenta ni un dominio, pero no garantiza disponibilidad y el hostname cambia al crear otro tunel. La URL depende de que Docker y este equipo sigan activos. [Documentacion oficial](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).

### Alternativa si Cloudflare devuelve HTTP 429

El 11 de diciembre de 2026 Cloudflare no pudo aprovisionar el tunel por limite temporal. Se habilito la alternativa:

```powershell
node scripts/security/staging-ssh-tunnel.mjs
```

Reutiliza las ocho imagenes ya desplegadas; toma su revision OCI y exige que coincidan. Verifica la clave ED25519 de localhost.run contra [la huella publicada por el proveedor](https://localhost.run/docs/security), usa `StrictHostKeyChecking=yes` y monta un known_hosts dedicado de solo lectura. El conector corre como nobody en un contenedor separado, sin capacidades y con raiz de solo lectura; solo reenvia `web:8080`. No usa claves SSH personales ni publica puertos administrativos.

La URL temporal puede pertenecer a `*.app.lhr.life`. El script comprueba su endpoint de revision y el bloqueo de escrituras antes de guardar deployment.json. No confunde el SHA de este cambio de infraestructura con el SHA que ya tienen las imagenes de la aplicacion. El mismo comando `staging.mjs stop` detiene el conector, pues usa el nombre y etiqueta de staging. [Funcionamiento de HTTPS en localhost.run](https://localhost.run/docs/cli).

## Configurar GitHub y pedir el escaneo

Tras verificar la URL publica, configurar en el environment `security-staging`:

- `SECURITY_TARGET_URL`: URL HTTPS temporal comprobada.
- `SECURITY_STAGING_REVISION`: SHA completo que devuelve el endpoint de revision.
- Conservar `CYBERLENS_API_BASE_URL` y el secret `CYBERLENS_API_KEY` ya verificados.

El workflow `cyberlens-scan.yml` hace checkout de **la revision desplegada**, vuelve a comprobar su SHA desde HTTPS y solo despues crea un escaneo. Esto permite analizar el commit desplegado aunque el commit que solicita la ejecucion solo agregue el pedido de escaneo. No se declara falsamente que ese commit de control sea la aplicacion desplegada.

El workflow se ejecuta manualmente cuando GitHub lo permita o mediante un cambio deliberado en `security/cyberlens-scan-request.json` dentro de la rama de implementacion. Cada ejecucion inicia un escaneo real y puede consumir una unidad de cuota; no reintentar la creacion de forma automatica. `concurrency` evita ejecuciones simultaneas.

Se conserva el JSON del resultado como artifact durante siete dias incluso si el gate falla. Hallazgos, respuestas incompletas, errores HTTP o revision incorrecta bloquean el job. La prueba `/quota` es independiente y no reemplaza el DAST.

## Detener la publicacion

```powershell
node scripts/security/staging.mjs stop
```

Detiene el tunel y solo los contenedores con la etiqueta `com.entradasya.project=hackers-cyberlens`. Conserva los volumenes sinteticos y no elimina datos del perfil local. Al detener el tunel, la URL deja de servir el entorno; antes de otro escaneo hay que volver a verificar la URL y revision y actualizar las variables de GitHub.
