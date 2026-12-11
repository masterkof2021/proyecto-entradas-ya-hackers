# Preparacion de Tenable mientras se habilita la cuenta

Estado: solicitud de acceso enviada por el usuario. No hay aun cuenta habilitada, token configurado ni escaneo real de Tenable verificado.

La integracion requiere **Tenable One Cloud Exposure** (antes Cloud Security) con **Container Image Scanning** y el token del asistente **GitHub Actions**. No se deben sustituir por las claves access/secret de Vulnerability Management, Nessus o un secret generico de service account.

Fuentes oficiales: [solicitud de acceso](https://www.tenable.com/cloud-security/evaluate) y [conexion de pipelines de imagenes](https://docs.tenable.com/cloud-exposure/Content/connect/workloads/connect-container-image-cicd-pipelines.htm).

## Lo que queda preparado

`.github/workflows/tenable-scan.yml` permite ejecutarlo manualmente desde `security/escaneos-cyberlens-tenable`, sin fusionar a main. No modifica staging ni inicia CyberLens. Los cambios a los archivos de preparacion en esta rama ejecutan solo pruebas con valores ficticios, sin acceso a credenciales ni solicitudes al proveedor; esto registra tambien el workflow en GitHub.

El parametro `execute_scans` es `false` por defecto. En ese modo solo valida presencia del secret y formato/destino de la URL. Si falta configuracion, falla antes de construir imagenes. Una configuracion valida no demuestra que el token autentique ni que la licencia incluya escaneos; esa comprobacion queda pendiente del proveedor.

Con `execute_scans=true`, tras superar la validacion, construye las ocho imagenes desde el SHA de la ejecucion y aplica la accion oficial fijada al mismo commit que la integracion de main. Escanea web, auth, events, orders, payments, tickets, notifications y checkin, con un maximo de dos trabajos simultaneos. No publica imagenes en un registro. Un hallazgo LOW o superior, error de API/accion o ausencia de informe impide aprobar. Los informes JSON se guardan como artifacts por servicio durante siete dias, tambien al fallar. Los otros servicios pueden terminar para conservar evidencia.

El workflow principal sigue exigiendo Tenable en main. Ambos usan `scripts/security/tenable-config.mjs`, que solo admite origen HTTPS bajo `.tenable.com`, sin usuario, contrasena, puerto no estandar, ruta, query ni fragmento. Nunca imprime el token. Las pruebas cubren configuracion ausente, destinos incorrectos y salida sin secretos.

## Cuando Tenable responda

1. Confirmar que la evaluacion incluye Container Image Scanning y API para CI/CD, los limites de imagenes/escaneos, la region y la fecha de caducidad. No contratar un plan de pago para esta prueba sin decidirlo expresamente.
2. Con rol de administrador, abrir **Settings > Integrations > Add Integration > GitHub Actions**. Crear la integracion `entradas-ya-github-actions` y conservar el token generado en un gestor de secretos.
3. Guardar el token directamente en [GitHub: New repository secret](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/settings/secrets/actions/new), nombre **TENABLE_API_TOKEN**. No pegarlo en el chat ni guardarlo en el repositorio.
4. Crear **TENABLE_API_URL** en [GitHub: Variables de Actions](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/settings/variables/actions), con el origen exacto que indique el asistente regional. No copiar una URL de la consola con rutas o parametros. El ejemplo de la documentacion es `https://app.tenable.com/`, pero debe confirmarse para la cuenta.
5. Ejecutar primero el preflight local a la configuracion de GitHub (no llama a Tenable):

```powershell
gh workflow run tenable-scan.yml --repo masterkof2021/proyecto-entradas-ya-hackers --ref security/escaneos-cyberlens-tenable -f execute_scans=false
```

6. Tras confirmar licencia y disponibilidad de ocho escaneos, ejecutar la matriz real:

```powershell
gh workflow run tenable-scan.yml --repo masterkof2021/proyecto-entradas-ya-hackers --ref security/escaneos-cyberlens-tenable -f execute_scans=true
```

7. Esperar a las ocho imagenes, descargar los artifacts y revisar tambien **Risks > Container Image CI/CD Scans** en Tenable. Registrar SHA, ejecucion, resultados y alcance. Si alguna imagen tiene hallazgos, corregirlos antes de afirmar que Tenable aprueba. No trasladar automaticamente las excepciones de Grype a otro proveedor.

## Criterio de cierre

La preparacion o el preflight pueden aprobar sin haber autenticado con Tenable. Solo una ejecucion real con las ocho imagenes aprobadas constituye evidencia de este control; tampoco sustituye los demas controles del workflow principal. El escaneo de imagenes no necesita la URL HTTPS temporal ni un tunel del equipo.
