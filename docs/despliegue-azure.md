# Despliegue académico en Azure Kubernetes Service

Actualizacion del 18/12/2026: el laboratorio fue desplegado y probado con un nodo `Standard_D4s_v4` en Spain Central, ACR Basic y GitHub OIDC. Tenable/CyberLens son opcionales por decision del propietario; los escaneres abiertos conservan su bloqueo. HTTPS usa un nombre Azure regional y Let's Encrypt autorizado por el propietario. Consultar el [informe del despliegue real](informe-despliegue-azure.md) para evidencias y estado de operacion por sesiones.

Uso por sesiones en PowerShell desde la raiz:

```powershell
./scripts/azure/session.ps1 start
./scripts/azure/session.ps1 status
./scripts/azure/session.ps1 stop
```

Un cluster detenido no sirve la web; conserva datos y reduce computo, pero no elimina todos los cargos auxiliares. No convertir la cuenta a pago ni desactivar el limite de gasto.

Bootstrap TLS: el operador aplica `namespace.json` una vez y prepara Secrets; GitHub tiene Azure RBAC Writer solo sobre `entradasya`, no Cluster Admin. `AZURE_PUBLISH_ONLY=true` permite publicar los artefactos escaneados antes de que exista TLS. El operador genera `acme-bootstrap.yaml` con `AZURE_DNS_LABEL`, lo aplica y ejecuta `certificate.py` con `LETSENCRYPT_TOS_ACCEPTED=true` y `AZURE_PUBLIC_HOST`. Este servidor temporal solo expone HTTP-01 y 404 para otras rutas. Despues de emitir TLS, crear/actualizar `web-tls`, cambiar `AZURE_PUBLISH_ONLY=false` y ejecutar el pipeline completo. El despliegue reemplaza la ruta temporal con HTTPS y el servidor temporal se elimina. Para renovar se repite el bootstrap durante una sesion programada, con una interrupcion breve. No hay renovacion automatica mientras AKS esta detenido.

Implementacion basada en el [contexto de Drive](contexto-clase-drive.md) y los [objetivos de Screencast](objetivos-clase-screencast.md). Se crearon AKS y ACR reales con autorizacion del propietario. El resultado del pipeline y de las pruebas funcionales determina el estado del despliegue; conservar sus enlaces como evidencia.

## Arquitectura preparada

Internet → LoadBalancer HTTPS:443 → Nginx:8443 → Services ClusterIP → siete servicios Node.js. PostgreSQL tiene seis bases y roles separados, un StatefulSet y un disco de 8 GiB. `events` y `tickets` tienen discos independientes de 2 GiB. Mailpit es interno; su bandeja usa almacenamiento temporal de demostración. No se añade RabbitMQ porque la aplicación coordina por HTTP.

Los ocho Dockerfiles conservan compilación por etapas, runtime `scratch`, usuario sin privilegios y bases por digest. Kubernetes añade filesystem de solo lectura, capabilities eliminadas, seccomp, token de ServiceAccount deshabilitado, límites de recursos, sondas y NetworkPolicies. Las imágenes publicadas se despliegan por digest.

`events` y `tickets` usan una réplica y estrategia Recreate por sus discos ReadWriteOnce. No escalar estos dos servicios sin diseñar almacenamiento compartido/objetos. La web usa dos réplicas; los otros servicios comienzan con una. No se habilita HPA implícitamente. PostgreSQL tiene una única instancia: no ofrece alta disponibilidad ni copias de seguridad configuradas. La eliminación de PVC o del grupo puede destruir datos: respaldar antes de cualquier limpieza.

## Pipeline y controles

`security.yml`: compilacion y pruebas → Gitleaks, Semgrep, Checkov Dockerfile, OSV, TruffleHog y Hadolint → ocho construcciones → verificacion del runtime, Trivy, Grype y Dockle → artefactos aprobados → ACR y AKS → verificacion SHA/HTTPS/cabeceras → Security gate. Tenable y CyberLens se agregan solo al habilitar sus respectivas variables.

La etapa Azure requiere la variable **de repositorio** `AZURE_DEPLOY_ENABLED=true`, ya configurada en este laboratorio. Los PR no despliegan y no reciben secretos cloud. `azure-deploy.yml` carga los archivos `docker save` del mismo run: no reconstruye las ocho imagenes despues del escaneo. Construye PostgreSQL con dependencias actualizadas, escanea PostgreSQL/Mailpit con Trivy y publica sus digests aprobados. Valida los manifiestos con Checkov Kubernetes. Los fallos bloquean; las credenciales externas solo son exigibles si se activa su integracion. No hay resultados simulados ni `continue-on-error`.

Excepciones Checkov limitadas por recurso: `CKV_K8S_35` conserva las interfaces de entorno existentes mediante referencias a claves de Secret. `CKV_K8S_40` conserva UID 70 de PostgreSQL Alpine; sigue siendo no root, sin capabilities ni escalamiento de privilegios. Los demas contenedores usan UID 10000 o superior. No se deshabilitan estas politicas globalmente.

El laboratorio usa `AKS_READONLY_STAGING=false` para registro, compra y checkin con pagos simulados. Para ejecutar DAST de terceros, preparar un entorno de pruebas apropiado y habilitar la integracion. Los cambios de base de datos no se revierten automaticamente.

## 1. Preflight, sin crear recursos

Ejecutar Bash desde la raíz (WSL, Linux o Azure Cloud Shell). Instalar Azure CLI, kubectl, kubelogin, Node.js 24 y Docker cuando se construyan imágenes localmente. En Windows los generadores Node funcionan también desde PowerShell, usando `$env:NOMBRE='valor'`.

```bash
az login
az account list -o table
az account set --subscription ID_SELECCIONADO
az aks get-versions --location REGION -o table
az vm list-usage --location REGION -o table
az vm list-skus --location REGION --resource-type virtualMachines --all -o table
```

Comprobar suscripción educativa activa, saldo, cuotas, región y SKU disponibles. El tier Free del control plane no hace gratuitos nodos, discos, ACR, tráfico ni LoadBalancer. Seleccionar presupuesto y capacidad antes de aprovisionar. El script verifica la política de regiones, restricciones del SKU y cuotas antes de crear recursos; usa dos nodos por defecto. La validación ARM real del laboratorio también aceptó un nodo de cuatro vCPU en Spain Central (`Standard_D4s_v4`), Chile Central (`Standard_D4s_v4`) y Brazil South (`Standard_D4as_v4`). Un nodo no ofrece tolerancia a fallos y necesita `AKS_NODE_COUNT=1` y `AKS_VALIDATED_SINGLE_NODE_LAB=true` después de validar la configuración concreta. No interpretar requests ni límites como recursos físicamente ilimitados. Ver el [resultado del preflight](preflight-cuenta-azure.md).

## 2. Infraestructura e identidad

Exportar valores elegidos; no copiar una versión o SKU incompatible con la cuenta:

```bash
export AZURE_SUBSCRIPTION_ID=...
export AZURE_LOCATION=...
export AZURE_RESOURCE_GROUP=rg-entradasya-demo
export AKS_NAME=aks-entradasya-demo
export ACR_NAME=nombreGlobalUnico
export AKS_VM_SIZE=...
export AKS_KUBERNETES_VERSION=...
bash scripts/azure/provision.sh
bash scripts/azure/github-identity.sh
```

Estos scripts crean recursos facturables y asignan permisos; no volver a ejecutarlos para iniciar una sesion. AKS usa Entra ID/RBAC, identidades administradas, cuentas locales deshabilitadas y Azure CNI con politicas. OIDC confia solo en el repositorio y environment `security-staging`, con los identificadores inmutables del propietario/repositorio consultados mediante `gh api`.

La identidad de CI tiene AcrPush solo en el ACR, Cluster User solo en AKS y RBAC Writer solo en `entradasya`. El operador crea el namespace y prepara los Secrets. El kubelet tiene AcrPull solo en ese ACR. El propietario tiene RBAC Cluster Admin solo en este AKS, conforme a su autorizacion; CI no tiene Cluster Admin ni Contributor de suscripcion.

Proteger el environment GitHub `security-staging` con las ramas de despliegue autorizadas; durante la revision del PR se usa `deploy/azure-aks`. Los secrets Azure y las variables de recursos/URL ya estan configurados. En otra instalacion, agregar `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` y las variables `AZURE_RESOURCE_GROUP`, `AKS_NAME`, `ACR_NAME`, `SECURITY_TARGET_URL`, `AZURE_DNS_LABEL` y `AKS_READONLY_STAGING`. La activacion Azure va a nivel repositorio. Los secretos Tenable/CyberLens solo se necesitan al activar su integracion; ver [seguridad](seguridad-pipelines.md).

Tenable se ejecuta en los jobs de imágenes, antes de entrar al environment: sus secrets/variables deben estar disponibles a nivel repositorio, conforme al pipeline existente. CyberLens y los identificadores Azure se configuran en `security-staging`.

## 3. Credenciales persistentes y HTTPS

Las credenciales se crean una sola vez y se almacenan solo en el clúster y en una copia privada del operador. No se guardan en Git, artefactos ni logs.

```bash
az aks get-credentials -g "$AZURE_RESOURCE_GROUP" -n "$AKS_NAME" --context "$AKS_NAME"
kubelogin convert-kubeconfig -l azurecli
kubectl create namespace entradasya --dry-run=client -o yaml | kubectl apply -f -
node scripts/azure/secrets.mjs
kubectl apply --server-side -f .local/azure/runtime-secret.json
kubectl -n entradasya create secret tls web-tls --cert=/ruta/cadena.pem --key=/ruta/clave.pem
```

El certificado debe ser válido para el dominio de `SECURITY_TARGET_URL`, con cadena completa y clave correspondiente. Obtenerlo por el mecanismo habitual del dominio (por ejemplo desafío DNS de ACME) antes del despliegue. No se automatiza la emisión/renovación; documentar la fecha de expiración y renovarlo. La clave se monta legible por el grupo de Nginx. No usar certificado autofirmado ni saltarse la verificación HTTPS para aprobar DAST.

El primer despliegue crea el LoadBalancer. Consultar `kubectl -n entradasya get svc web -w`, apuntar el DNS del dominio a su IP y volver a ejecutar el pipeline una vez resuelto. La primera ejecución puede esperar o fallar la comprobación HTTPS mientras se configura DNS; eso no equivale a aprobación. No se expone HTTP ni la bandeja Mailpit públicamente.

Conservar `runtime-secret.json` con ACL privada y respaldo seguro. PostgreSQL ejecuta la inicialización de bases solo sobre un disco vacío. **No regenerar ni cambiar contraseñas en Kubernetes sobre un disco existente** sin rotarlas también en PostgreSQL. El generador se niega a sobrescribir su archivo privado.

## 4. Despliegue automático de staging

Subir los cambios revisados a GitHub cuando corresponda, configurar lo anterior y activar `AZURE_DEPLOY_ENABLED=true`. Ejecutar Seguridad EntradasYa desde `main`. El pipeline publica las imágenes aprobadas, genera manifiestos sin secretos, espera PostgreSQL, ejecuta seis migraciones con bloqueo transaccional ya existente, arranca la aplicación y comprueba la revisión servida por HTTPS.

Antes de ejecutar en Azure revisar los manifiestos generados y los informes de Checkov. Si las políticas detectan un problema, corregirlo o documentar una excepción específica y justificada; no desactivar el escáner globalmente.

## 5. Presentación funcional con las mismas imágenes

Descargar `images.json` del artefacto `azure-deployment-evidence` del run aprobado y guardarlo en `.local/azure/images.json`. Usar un clúster/namespace de demostración dedicado (estos scripts usan el namespace fijo `entradasya`). No compartir staging con datos reales.

```bash
export AKS_CONTEXT="$AKS_NAME"
export PUBLIC_URL=https://DOMINIO_DEL_CERTIFICADO
export READONLY_STAGING=false
# Solo para la demo: crea las cuentas de prueba conocidas del README.
export SEED_DEMO_AUTH=true
bash scripts/azure/deploy.sh
```

Los eventos pueden crearse desde la web con la cuenta organizadora. El seed automático de imágenes/eventos local no se ejecuta en AKS: no se inventan datos ni se depende de un ID local de organizador. La aplicación admite registro, compra con pago simulado, correo a Mailpit, PDF/QR y checkin. Consultar correo con `kubectl -n entradasya port-forward svc/mailpit 8025:8025`; abrir localhost:8025.

Probar: registro/login, evento publicado con cupos, compra aprobada/rechazada, correo, descarga PDF, primer ingreso aceptado y repetido rechazado. Mostrar `kubectl get pods,svc,pvc -n entradasya` y la reposición de un Pod stateless eliminado en el entorno de demo. Validar persistencia tras recrear `events`/`tickets` de uno en uno. No eliminar PVC.

## Operación y límites

- Diagnóstico: `kubectl -n entradasya get events --sort-by=.lastTimestamp`, `describe pod`, `logs job/migrate-auth` y `logs deployment/SERVICIO`. No volcar Secrets.
- Falta de cuota/SKU: elegir una combinación realmente disponible; no se aprovisiona otro clúster automáticamente.
- ImagePullBackOff: revisar AcrPull de la identidad kubelet y el digest. Los roles pueden tardar en propagarse.
- Pending: revisar requests, capacidad, StorageClass `managed-csi` y eventos de montaje.
- Nginx conserva resolución de Services al inicio: los Services se crean antes de la web. Si se recrea un Service con otra IP, reiniciar web.
- Rollback: conservar el artefacto `images.json` anterior y volver a aplicar esa revisión solo tras verificar compatibilidad con las migraciones; no deshacer SQL automáticamente.
- Los escaneos pueden bloquear también imágenes de apoyo por CVE nuevas. Actualizar referencias, volver a escanear y validar; no prometer cero vulnerabilidades sin informes reales.
- Para producción faltan, entre otros, backups/restauración probados, HA, renovación automática de TLS y revisión del modelo de autenticación de la aplicación. Este alcance es académico.

Fuentes técnicas: [AKS y acceso](https://learn.microsoft.com/en-us/azure/aks/learn/quick-kubernetes-deploy-bicep), [OIDC GitHub/Azure](https://learn.microsoft.com/en-us/azure/developer/github/connect-from-azure-openid-connect), [discos CSI](https://learn.microsoft.com/en-us/azure/aks/create-volume-azure-disk).
