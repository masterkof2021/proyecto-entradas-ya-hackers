# Preflight antes de crear AKS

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

La documentación general de pools de sistema indica dos nodos, pero la API validó uno para este laboratorio Free. No confundir esta excepción validada con una recomendación de producción ni con un despliegue ya realizado.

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

## Pendientes antes de una ejecución con cargos

- Acordar uso por sesiones o disponibilidad 24/7 y confirmar la estimación total de la región elegida.
- Configurar GitHub/Azure OIDC y los secretos de Tenable/CyberLens que el pipeline actual exige. Los secretos no se solicitan ni se guardan en el chat.
- No hay dominio propio. AKS puede asignar un nombre regional `*.cloudapp.azure.com` mediante `service.beta.kubernetes.io/azure-dns-label-name`; este nombre no incluye un certificado TLS. La emisión/renovación del certificado debe resolverse y validarse antes del DAST.
- No cambiar la suscripción a pago ni deshabilitar su límite de gasto para resolver cuota sin decisión explícita del propietario.

Cambios Azure realizados en el preflight: registro de Microsoft.ContainerService y Microsoft.ContainerRegistry, y un grupo vacío `rg-entradasya-dev-eastus` para validaciones. No se crearon AKS, ACR, nodos, discos o balanceadores. El grupo vacío no genera cómputo facturable.

Fuentes: [pools de sistema](https://learn.microsoft.com/en-us/azure/aks/use-system-pools), [stop/start y cómputo](https://learn.microsoft.com/en-us/azure/aks/start-stop-cluster), [DNS regional del LoadBalancer](https://learn.microsoft.com/en-us/azure/aks/static-ip).
