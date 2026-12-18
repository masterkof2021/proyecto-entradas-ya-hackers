# Despliegue real de EntradasYa en Azure

El 18/12/2026 se desplego y verifico EntradasYa en AKS. El [pipeline completo aprobado](https://github.com/masterkof2021/proyecto-entradas-ya-hackers/actions/runs/50275157815) publico y desplego la revision `9e059a9b41d732084eb0229319793878b7b55ffd`. El [resumen verificable](evidencias-despliegue-azure.json) conserva digests, migraciones, comprobaciones y estado final. Los informes completos estan en los artefactos del run; su retencion es limitada.

Direccion de la aplicacion durante las sesiones: [EntradasYa HTTPS](https://entradasya-207ae2e2-dev.spaincentral.cloudapp.azure.com/). La web requiere que AKS este encendido.

## Infraestructura y acceso

| Componente | Configuracion verificada |
| --- | --- |
| Grupo / region | `rg-entradasya-dev` / Spain Central |
| AKS | `aks-entradasya-dev`, Kubernetes 1.36.6, tier Free |
| Nodo | Uno `Standard_D4s_v4`, 4 vCPU / 16 GiB |
| Registro | `eya207ae2e2spain`, ACR Basic, sin cuenta admin |
| Aplicacion | Nueve Deployments y un StatefulSet; once Pods listos antes de detener |
| Datos | Standard SSD LRS: PostgreSQL 8 GiB, portadas 2 GiB, PDF 2 GiB |
| HTTPS | Let's Encrypt, certificado valido hasta el 18/03/2027 |

Se aplicaron los alcances autorizados: propietario con Azure Kubernetes Service RBAC Cluster Admin solo en este AKS; kubelet con AcrPull solo en este ACR; identidad `entradasya-github` con Cluster User solo en ese AKS, RBAC Writer solo en `entradasya` y AcrPush solo en ese ACR. OIDC se limita al repositorio del equipo y al environment `security-staging`, incluyendo sus identificadores inmutables. CI no tiene Cluster Admin ni Contributor de suscripcion.

Las credenciales runtime y la clave TLS permanecen en Secrets y en la copia local ignorada por Git. El operador hace el bootstrap del namespace y de los Secrets. La identidad CI administra unicamente el namespace autorizado.

## Pipeline y resultados

El run aprobado termino en `success`, incluido el Security gate. Compilo y verifico tipos; ejecuto Gitleaks, Semgrep, Checkov Dockerfile, OSV, TruffleHog y Hadolint; construyo las ocho imagenes propias y las aprobo con Trivy, Grype y Dockle. Publico los mismos archivos escaneados y desplego por digest. Las diez referencias efectivamente usadas se compararon con el archivo aprobado.

PostgreSQL se actualizo a Alpine 3.24 y reemplazo el antiguo binario gosu por su-exec. Mailpit usa un runtime scratch con su ejecutable estatico, certificados y zonas horarias. Ambos informes Trivy terminaron sin hallazgos reportados. No se ignoraron sus CVE ni se desactivo el bloqueo.

Checkov Kubernetes: **1411 comprobaciones aprobadas, 0 fallidas, 15 excepciones especificas y 0 errores de parseo**. Las excepciones documentadas corresponden a referencias de entorno a Secrets y al UID 70 soportado por PostgreSQL. No son exclusiones globales.

Las seis migraciones finalizaron con `succeeded=1`. Sus estados se guardan antes de eliminar los Jobs, liberando capacidad del nodo para las actualizaciones. La etapa espera conectividad HTTPS real del balanceador. Las verificaciones GET consumen las respuestas y reintentan errores de transporte de forma limitada; HTTP, cabeceras y SHA incorrectos siguen bloqueando. Doce pruebas de seguridad/configuracion/transporte aprobaron.

Se comprobaron certificado HTTPS, SHA publico exacto y cabeceras sobre seis rutas, incluidas API, archivos estaticos y errores 404. **Tenable y CyberLens permanecen desactivados como integraciones opcionales**, conforme a la decision del propietario; no se afirma una ejecucion DAST de esos proveedores.

## Pruebas funcionales reales

`scripts/azure/smoke-cloud.py`, contra la URL HTTPS, aprobo registro/login, subida de portada WebP, creacion de evento/sector/publicacion, compra con pago simulado aprobado e idempotencia, y pago rechazado con HTTP 422 sin emitir entrada. Descargo un PDF valido, recupero su codigo impreso y verifico primer ingreso aceptado, repetido rechazado y contador igual a uno.

El correo correspondiente a la orden se encontro en Mailpit mediante su API interna y port-forward local. Mailpit no expone su bandeja publicamente. Se reiniciaron `tickets`, `events` y `auth`: persistieron el PDF y la portada con igual SHA-256, el evento, el usuario y el checkin. El PDF de la ultima prueba tuvo 5131 bytes. Los detalles de IDs y correos ficticios quedan en `.local/azure/`.

La cartelera fue comprobada en el navegador con nueve eventos de demostracion. Los cuatro eventos creados por las pruebas se marcaron cancelados y sus registros se conservaron para auditoria. Fechas, ventas y pagos son simulados.

## Operacion y costos

Desde la raiz del proyecto, en PowerShell:

```powershell
./scripts/azure/session.ps1 start
./scripts/azure/session.ps1 status
./scripts/azure/session.ps1 stop
```

**Estado final confirmado: `Stopped`, con aprovisionamiento `Succeeded`.** Mientras AKS esta detenido no sirve la web. Los PVC y datos se conservaron.

Antes de un despliegue manual o de integrar el PR en `main`, ejecutar `session.ps1 start`: un push a `main` activa el pipeline Azure. CI no tiene permiso para encender el cluster y no lo inicia automaticamente. El informe identifica la revision realmente desplegada; los commits posteriores de documentacion no cambian esa revision en ejecucion.

El nodo tiene una tarifa minorista consultada de **0,214 USD/h de computo**, adicional a discos, ACR, balanceador, dos IP publicas y trafico. ACR Basic: referencia regional de 0,1666 USD/dia; las dos IP Standard: 0,005 USD/h cada una. Se observo tambien un disco de sistema Premium LRS de 32 GiB. Estos componentes pueden generar cargos mientras el nodo esta detenido. No se presenta una cifra total porque la consulta regional del balanceador no devolvio una tarifa verificable. Consultar el [preflight](preflight-cuenta-azure.md) y [precios de Load Balancer](https://azure.microsoft.com/en-us/pricing/details/load-balancer/).

La suscripcion educativa mantiene su limite de gasto activado. Saldo e identificadores de facturacion se guardan solo en el informe privado ignorado por Git; la facturacion puede reflejar el consumo con retraso.

Es un laboratorio de un nodo, con interrupciones durante reinicios y sin alta disponibilidad ni backups/restauracion configurados. TLS debe renovarse antes del 18/03/2027 mediante el bootstrap documentado, durante una sesion; no hay renovacion automatica con AKS detenido. Las cuentas, pagos y autenticacion de demostracion requieren revision antes de cualquier uso productivo. La [guia operativa](despliegue-azure.md) describe bootstrap, migraciones y recuperacion.
