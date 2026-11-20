# Presentación local - equipo Hackers

## Abrir y detener

Desde el Explorador de Windows, abre `INICIAR.cmd` en la raíz del proyecto. Inicia la aplicación en Ubuntu-24.04 y abre el navegador en la URL efectiva, normalmente http://localhost:8080; si está ocupado, usa 8088. La bandeja de correo de prueba está en http://localhost:8025.

Usa `DETENER.cmd` para cerrar los procesos de la aplicación conservando sus datos. No se necesita Internet para el uso diario una vez instaladas las dependencias y cargados los eventos.

El código está en la carpeta `proyecto-entradas-ya-hackers` de Windows. PostgreSQL, credenciales, PDF, imágenes subidas, correos y logs se guardan en `$HOME/.local/share/proyecto-entradas-ya-hackers` del usuario de Ubuntu. PostgreSQL necesita permisos Linux; por eso sus datos no se guardan en NTFS. Estos datos privados no se suben a GitHub. La carpeta `.local/` del código contiene herramientas descargadas y también está excluida de Git.

Las dependencias Node.js están en `dependencies/node_modules` dentro del mismo directorio de datos de Ubuntu. La carpeta del código contiene un enlace Linux `node_modules` a esas dependencias para evitar demoras de lectura por NTFS. Ejecuta npm desde Ubuntu. Para reinstalarlas, repite `bash scripts/setup-wsl.sh`.

## Cuentas y recorrido

| Rol | Correo | Contraseña |
| --- | --- | --- |
| Organizador | organizador@example.test | demo-entradasya |
| Portero | portero@example.test | demo-entradasya |
| Cliente | Crear desde la web | Elegida al registrarse |

1. Abrir la cartelera y mostrar los eventos de demostración.
2. Registrar un cliente y comprar una o dos entradas. El código de pago `0000` se rechaza; usar `1234` para aprobar. Es una simulación.
3. Abrir Mis compras y Mis entradas, y descargar un PDF con QR.
4. Mostrar el correo de confirmación en Mailpit.
5. Iniciar sesión como portero, elegir el evento e introducir el código del PDF. El primer ingreso se permite y el segundo se rechaza. La entrada manual permite presentar sin cámara.
6. Iniciar como organizador para mostrar sectores, cupos, publicación de eventos y reporte de ventas.

## Preparar otro equipo Windows

Instalar Ubuntu-24.04 en WSL2. En la terminal Ubuntu, entrar a la carpeta del clon y ejecutar:

```bash
bash scripts/setup-wsl.sh
```

El instalador usa sudo para PostgreSQL, Nginx y utilidades. Descarga Node.js y Mailpit con comprobación SHA-256, instala paquetes, prepara seis bases, aplica migraciones y carga eventos. Admite clonar bajo `/mnt/c/`; guarda los datos de ejecución en el sistema de archivos de Ubuntu. `ENTRADASYA_SKIP_APT=1` permite omitir la instalación del sistema cuando las dependencias ya están disponibles.

Los lanzadores Windows seleccionan Ubuntu-24.04. Si se usa otra distribución, cambiar ese nombre en ambos `.cmd`.

## Comandos desde Ubuntu

```bash
bash scripts/presentacion-wsl.sh start
bash scripts/presentacion-wsl.sh stop
bash scripts/presentacion-wsl.sh seed
bash scripts/presentacion-wsl.sh check
bash scripts/presentacion-wsl.sh browser
```

`check` ejecuta TypeScript y las pruebas de integración del repositorio. `browser` requiere Chromium y `pdftotext`; ejecuta el recorrido automatizado con bases temporales. Las pruebas no usan las compras de la presentación.

En esta instalación se usa Chromium de Ubuntu (Snap). El lanzador sitúa los temporales de prueba en `$HOME/.cache/entradasya-tests`, una ruta visible tanto para Node.js como para el navegador. Se amplió la espera inicial y de reinicios de los servicios para trabajar con el código en un disco de Windows a través de WSL.

Para ver los logs:

```bash
tail -n 80 "$HOME/.local/share/proyecto-entradas-ya-hackers/app.log"
```

## Contexto y alcance

Se revisaron los subtítulos automáticos del [video de clase, 1:29:20 a 1:50:00](https://www.youtube.com/watch?v=t_HgxUvpSXk&t=5360s). El docente permite un lenguaje único, pagos simulados y una entrega inicial sencilla con servicios comunicándose. El flujo incluye roles, eventos, cupos, compra, tickets e ingreso único; el correo puede incorporarse después en la entrega mínima.

Esta base conserva React y siete backends TypeScript, seis bases PostgreSQL, Nginx y Mailpit. Se usa el PDF de requerimientos como contexto funcional. Las indicaciones de despliegue en VM y pipeline de la clase quedan como alcance académico posterior: la solicitud actual es presentar localmente y guardar el proyecto en GitHub.

## Origen y correcciones

Base: `borysinho/cao-entradas-ya-v1`, commit `b51f81d`. Ese commit eliminó `docs/`, incluyendo el contrato OpenAPI que el código carga al arrancar. Se restauró `docs/` del commit `06a72c6` del mismo repositorio, manteniendo la validación de API.

Se añadieron lanzadores para Windows y una adaptación del instalador para conservar el código bajo `Modulo 3` con datos persistentes en Ubuntu. El remoto `upstream` conserva la referencia al autor original; `origin` apunta al repositorio del equipo.

Los archivos de entorno, bases, correos, PDF generados, herramientas y dependencias se excluyen del repositorio. Las cuentas anteriores son ficticias y sirven exclusivamente para la demo local.
