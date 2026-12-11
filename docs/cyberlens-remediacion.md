# Correccion de las seis observaciones de CyberLens AI

Se toma como referencia el [primer escaneo real](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48724197522) del 11 de diciembre de 2026: 82/100, una observacion alta, una media y cuatro bajas.

| Hallazgo | Cambio aplicado |
| --- | --- |
| HSTS ausente | `Strict-Transport-Security: max-age=63072000` |
| X-Frame-Options ausente | `X-Frame-Options: DENY`, conservando CSP `frame-ancestors 'none'` |
| Referrer-Policy ausente | `Referrer-Policy: strict-origin-when-cross-origin` |
| Permissions-Policy ausente | `camera=(self), microphone=(), geolocation=(), payment=()` |
| Server: nginx | Modulo oficial headers-more y `more_clear_headers Server` |
| Cache-Control ausente | `Cache-Control: no-store`; se ocultan Cache-Control/Expires del upstream para evitar politicas contradictorias |

Las cabeceras se configuran con `always` en el bloque server para cubrir respuestas correctas y de error. No se usa un `add_header` dentro de los location, que en Nginx 1.28 impediria heredar las cabeceras del server. La ruta del SHA hereda tambien `no-store` y ya no agrega una directiva de cache distinta.

## Decisiones funcionales

- La camara queda permitida solo al propio origen porque el portero la usa para leer QR. No se deshabilita el lector siguiendo sin adaptar la sugerencia generica del escaner. El navegador sigue requiriendo el permiso del usuario.
- HSTS solo se aplica al hostname de la respuesta. No se agregan `includeSubDomains` ni `preload` en el dominio temporal de un proveedor que no administramos. Los navegadores solo aceptan HSTS recibido por HTTPS; el desarrollo HTTP local no se fuerza a usar certificados.
- `server_tokens off` ya ocultaba la version, pero mantenia el nombre Nginx. Por ello se instala `nginx-mod-http-headers-more` desde el mismo repositorio Alpine que Nginx y se copia su modulo y dependencias al rootfs minimo, con inventario APK. No se parchea el binario ni se elimina el inventario del escaner.
- `no-store` cubre tambien los assets actuales: sus nombres, como `main.js`, no estan versionados por hash. No se impone un cache largo sobre archivos que cambian con cada despliegue.

Referencias: [cabeceras y herencia en Nginx](https://nginx.org/en/docs/http/ngx_http_headers_module.html), [headers-more](https://github.com/openresty/headers-more-nginx-module) y [politica de permisos para la camara](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy/camera).

## Verificacion antes del nuevo escaneo

`scripts/security/verify-headers.mjs` comprueba respuestas HTTP reales para la portada, JavaScript, API de eventos, endpoint del SHA y dos rutas 404. Exige las cinco politicas, ausencia de Server y conservacion de CSP/nosniff. El workflow de CyberLens vuelve a confirmar el SHA desplegado y estas cabeceras por HTTPS antes de crear otro escaneo; un fallo de comprobacion impide consumir cuota.

```powershell
node scripts/security/verify-headers.mjs URL_DEL_STAGING
```

El staging se reconstruye desde un commit guardado. Su URL y el SHA comprobado se actualizan en las variables de `security-staging` y en el despliegue de GitHub. La solicitud de escaneo es un cambio de control separado; el job hace checkout del SHA realmente desplegado y no lo confunde con el SHA de esa solicitud. Las observaciones no se suprimen: el segundo informe de CyberLens decide si el gate aprueba.

El primer informe demostro que `summary.total_tests` no coincide con las pruebas enumeradas (6 frente a 20). Cuando existe `headers_analysis`, el cliente comprueba la lista de pruebas, sus estados booleanos y los conteos total/aprobadas/fallidas. Solo acepta cero fallos si hay pruebas efectivamente enumeradas y los conteos coinciden; tambien exige resumen y detalle de vulnerabilidades vacios. Asi no confunde cero hallazgos con cero pruebas ni aprueba un resumen contradictorio. Esta situacion tiene una prueba de regresion.

## Resultado verificado: 11 de diciembre de 2026

- [Escaneo real aprobado en GitHub Actions](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48771228675): `success`.
- Scan ID: `9bc2b93f-ab68-432e-b63e-a5e6a6a18549`, estado `completed`, puntuacion **100/100**, **cero vulnerabilidades** de cualquier severidad.
- URL evaluada: `https://6c8e901b22dd58.app.lhr.life`.
- Revision desplegada y comprobada por HTTPS: `dcb2aea666e2a60535f836b5b647b0acc78e24ff`. Las ocho imagenes comparten esa revision OCI.
- Los seis identificadores del primer informe (`hsts_header`, `x_frame_options`, `referrer_policy`, `permissions_policy`, `server_disclosure`, `cache_control`) tienen ahora `passed: true`. No se agregaron excepciones.
- El segundo informe enumera **19 pruebas HTTP aprobadas y cero fallidas**, frente a 20 en el primero. Se conserva el conteo realmente devuelto por el proveedor: no se afirma que sean veinte pruebas en esta ejecucion. `summary.total_tests` devuelve cero, aunque `headers_analysis.tests` contiene las 19 pruebas y sus conteos coinciden. Las ocho comprobaciones pasivas de exposicion de base de datos tambien tienen `passed: true`.
- [CI del codigo desplegado](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48770312259): compilacion, controles de codigo y las ocho imagenes aprobados.
- [Consulta posterior GET /quota](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48771466334): **2 de 5 escaneos usados; quedan 3**, sin crear otro escaneo.

El primer intento de este ciclo ([48770868530](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/48770868530)) se detuvo en la comprobacion del despliegue por HTTP 502 del dominio temporal, antes de crear un escaneo. Se renovo el tunel y se actualizo `SECURITY_TARGET_URL` y el estado del [despliegue de GitHub 8469498016](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/deployments). `SECURITY_STAGING_REVISION` conserva el SHA de la aplicacion evaluada; un commit posterior solo de documentacion no cambia esa revision desplegada.

El JSON original esta en `.local/security/ci-48771228675/cyberlens-staging-report/cyberlens.json` y en el artifact `cyberlens-staging-report` de la ejecucion, con retencion de siete dias. Este resultado corresponde al escaneo gratuito externo y pasivo; no evalua configuracion de base de datos con credenciales. El proveedor marca la inspeccion detallada del certificado como no disponible en su runtime, aunque la prueba figure aprobada.

La URL de localhost.run es temporal, puede rotar y depende de Docker y de este equipo. Antes de otro escaneo se debe volver a verificar la URL activa y actualizar GitHub. Para detener solo este staging: `node scripts/security/staging.mjs stop`. Tenable sigue pendiente de cuenta y credenciales; este resultado no acredita su ejecucion.
