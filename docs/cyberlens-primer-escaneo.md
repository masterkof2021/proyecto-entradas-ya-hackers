# Primer escaneo real de CyberLens AI

Fecha: 11 de diciembre de 2026. [Ejecucion y artifact del informe](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48724197522).

## Objetivo y despliegue comprobado

- URL de pruebas: <https://2055999e23427b.app.lhr.life> (temporal; depende del tunel y de Docker).
- Revision de la aplicacion: `5d533b15d01073cf6d41d7806c7666182bc8a1a0`.
- Commit que solicito la ejecucion: `142e626db74af099fbc3dc896ec4387646916940`. Este cambio de control e infraestructura no es la revision de las imagenes analizadas.
- [CI de la revision desplegada](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48723241266): aprobado.
- Despliegue GitHub: ID `8463604030`, environment `security-staging`, marcado exitoso despues de verificar HTTPS y el SHA publico.
- Variables configuradas: `SECURITY_TARGET_URL`, `SECURITY_STAGING_REVISION` y `CYBERLENS_API_BASE_URL`; la clave sigue exclusivamente en el secret `CYBERLENS_API_KEY`.

Las ocho imagenes del staging tienen el SHA en su etiqueta OCI y el frontend devuelve ese mismo valor en `/.well-known/entradasya-revision.json`, generado durante la compilacion. El job de GitHub hizo checkout de esa revision y confirmo el endpoint por HTTPS antes de llamar a la API de CyberLens. No se limito a confiar en la variable declarada.

Se utilizo un perfil Docker con datos sinteticos, secretos y red separados. Solo la web es accesible publicamente y rechaza escrituras con HTTP 405. PostgreSQL, Mailpit y los siete backends no publican puertos. El escaneo es pasivo sobre esta superficie; no valida compras, autenticacion ni operaciones POST.

Cloudflare devolvio HTTP 429 en dos intentos de aprovisionamiento, sin consumir cuota de CyberLens. El conector alternativo localhost.run verifica su clave SSH oficial, no utiliza claves personales y reenvia exclusivamente el frontend.

## Resultado del proveedor

- Scan ID: `529731c2-b342-4cfb-a009-2d1d80508da2`.
- Estado del escaneo: `completed`.
- Puntuacion global reportada: **82/100**.
- Hallazgos: **0 criticos, 1 alto, 1 medio y 4 bajos**.
- Estado del job: **failure**, porque el control rechaza vulnerabilidades; la creacion y consulta del escaneo funcionaron.

| Severidad de CyberLens | Prueba | Resultado reportado |
| --- | --- | --- |
| Alta | `hsts_header` | Falta Strict-Transport-Security |
| Media | `x_frame_options` | Falta X-Frame-Options |
| Baja | `referrer_policy` | Falta Referrer-Policy |
| Baja | `permissions_policy` | Falta Permissions-Policy |
| Baja | `server_disclosure` | Se publica Server: nginx |
| Baja | `cache_control` | Falta Cache-Control |

El informe `headers_analysis.summary` indica **20 comprobaciones, 14 aprobadas y 6 fallidas**. Por separado, `data.summary.total_tests` devuelve 6; se conserva esa discrepancia del contrato y no se interpreta como evidencia de solo seis comprobaciones. El JSON original permite revisar ambos campos.

La aplicacion ya envia CSP con `frame-ancestors 'none'` y `X-Content-Type-Options: nosniff`. Por ello el hallazgo de X-Frame-Options requiere contextualizar la proteccion CSP existente; no demuestra por si solo clickjacking explotable. Asimismo `server_tokens off` ya elimina la version de Nginx, pero no el nombre del producto. Estas precisiones no suprimen los resultados del escaner ni cambian el gate.

Los hallazgos se registran para su remediacion posterior. No se agregaron excepciones a CyberLens ni se inicio otro escaneo para forzar un resultado favorable.

## Evidencia y ciclo de vida

El JSON original se descargo a `.local/security/ci-48724197522/cyberlens-staging-report/cyberlens.json`. El artifact remoto se conserva durante siete dias. La informacion de URL, imagenes y revision esta en `.local/docker-cyberlens/deployment.json`.

Para detener solo el entorno de pruebas y su publicacion:

```powershell
node scripts/security/staging.mjs stop
```

El estado publico deja de ser valido al detener o rotar el tunel. Antes de repetir un escaneo se debe volver a comprobar la URL y actualizar la revision declarada si se reconstruye el entorno. La cuota se comprueba separadamente con GET `/quota`, que no crea escaneos.
