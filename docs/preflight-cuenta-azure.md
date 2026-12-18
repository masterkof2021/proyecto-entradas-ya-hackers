# Preflight y decision de despliegue AKS

Revisión realizada el 18 de diciembre de 2026 mediante Azure CLI, API ARM y Retail Prices API. Los datos de saldo, identificadores de facturación y cuenta se conservan únicamente en el informe privado `.local/azure/account-preflight.md`, ignorado por Git.

## Resultados de viabilidad

La suscripción educativa tiene política de regiones: Canada Central, Chile Central, Brazil South, Spain Central y West US. La lista general de regiones de Azure no significa que la suscripción pueda desplegar en todas ellas. El generador de infraestructura ahora verifica esta política antes de crear recursos facturables.

Validaciones ARM sin creación de clúster:

| Región | Tamaño | Nodos | Resultado |
| --- | --- | --- | --- |
| East US | Standard_D4as_v4 | 1 | Rechazado por política de región |
| West US | Standard_D4as_v4 | 1 | SKU no permitido para AKS en esta cuenta/región |
| Canada Central | Standard_D4as_v4 | 1 | SKU no permitido |
| Canada Central | Standard_D4as_v7 | 1 | ErrCode_InsufficientVCPUQuota: requiere 4, disponibles 0 en StandardDasv7Family |
| Chile Central | Standard_D4as_v4 | 1 | SKU no permitido |
| Spain Central | Standard_D4as_v4 | 1 | SKU no permitido |
| Brazil South | Standard_D4as_v4 | 1 | Validación satisfactoria |
| Chile Central | Standard_D4s_v4 | 1 | Validación satisfactoria |
| Spain Central | Standard_D4s_v4 | 1 | Validación satisfactoria |

La documentacion general de pools de sistema indica dos nodos, pero la API valido uno para este laboratorio Free. Posteriormente se creo un nodo D4s v4 en Spain Central. Esta configuracion academica no ofrece tolerancia a fallos.

Las familias examinadas tienen cuota total regional de 6 vCPU y, para familias legacy relevantes, 4 vCPU de familia. Esto permite un nodo de 4 vCPU en una configuración validada, pero no otro nodo de esa misma familia para un upgrade con surge. Planificar las actualizaciones con downtime o ampliar cuota si la cuenta lo permite; no prometer upgrades sin interrupción.

## Tarifas consultadas

Precios minoristas Linux de consumo en USD por hora, obtenidos de `https://prices.azure.com/api/retail/prices` con filtros de SKU/región; no son una cotización contractual ni garantizan disponibilidad al crear.

| Configuración validada | Nodo/hora | Solo cómputo/24 h | Solo cómputo/730 h |
| --- | ---: | ---: | ---: |
| Spain Central D4s v4, 1 nodo | 0,214 | 5,136 | 156,22 |
| Chile Central D4s v4, 1 nodo | 0,269 | 6,456 | 196,37 |
| Brazil South D4as v4, 1 nodo | 0,306 | 7,344 | 223,38 |

La opción menos costosa entre las que se validaron es Spain Central. Estas cifras **no incluyen** discos de sistema/datos, ACR, LoadBalancer, IP públicas, operaciones de disco, tráfico ni impuestos. No son un costo total. La consulta de LoadBalancer no devolvió tarifas en los filtros usados; queda pendiente confirmar ese componente en la calculadora antes de comprometer un presupuesto total. ACR Basic consultado en West US: 0,1666 USD/día; Standard IPv4: 0,005 USD/hora por IP. Deben recotizarse en la región elegida.

Para minimizar crédito, desarrollar y probar localmente y encender AKS durante sesiones compartidas/presentación. `az aks stop` elimina costos de cómputo mientras está detenido, pero no convierte ACR, discos e IP en gratuitos. El entorno no estará disponible mientras esté detenido.

## Decisiones autorizadas y configuracion real

- El propietario eligio encender AKS solo durante sesiones de desarrollo para ahorrar credito.
- Se creo `aks-entradasya-dev` en `rg-entradasya-dev`, con un D4s v4, Kubernetes 1.36.6 y ACR Basic `eya207ae2e2spain`.
- GitHub OIDC usa Cluster User sobre ese AKS, RBAC Writer solo en `entradasya` y AcrPush solo en ese ACR. Kubelet usa AcrPull; el propietario recibio Cluster Admin solo en ese AKS. Los alcances fueron autorizados expresamente.
- Tenable/CyberLens son opcionales por decision del propietario. Los escaneres abiertos siguen siendo obligatorios.
- Sin dominio propio: se configuro `entradasya-207ae2e2-dev.spaincentral.cloudapp.azure.com` y se emitio Let's Encrypt con consentimiento del propietario. Vence el 18/03/2027; renovar durante una sesion antes del vencimiento.
- Se observaron dos IP publicas Standard (salida AKS y entrada web): la tarifa de referencia de 0,005 USD/h por IP suma 0,01 USD/h solo por IP, adicional a otros componentes. No confundirla con el costo total de red.
- No cambiar la suscripción a pago ni deshabilitar su límite de gasto para resolver cuota sin decisión explícita del propietario.

El preflight inicial solo registro los proveedores y creo el grupo vacio `rg-entradasya-dev-eastus` para validaciones. Tras las autorizaciones se aprovisionaron los recursos anteriores en Spain Central. El grupo vacio permanece sin computo facturable. El resultado funcional y el estado de apagado deben comprobarse en el informe final, sin publicar informacion financiera privada.

Fuentes: [pools de sistema](https://learn.microsoft.com/en-us/azure/aks/use-system-pools), [stop/start y cómputo](https://learn.microsoft.com/en-us/azure/aks/start-stop-cluster), [DNS regional del LoadBalancer](https://learn.microsoft.com/en-us/azure/aks/static-ip).
