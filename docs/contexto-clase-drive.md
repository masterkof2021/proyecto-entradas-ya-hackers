# Contexto de clase para el despliegue en Kubernetes

Fuente: [grabación de Drive del 14 de diciembre de 2026](https://drive.google.com/file/d/14NuRkunD_Z4MmruMKdy3HSwYw9l1sWGr/view). Intervalo revisado mediante transcripción local: **00:22:00–02:31:00**.

Método: audio mono a 16 kHz, transcrito con faster-whisper, modelo multilingüe `small`, CPU int8, idioma español, VAD y beam size 5. Se completaron 196 segmentos. Las marcas se ajustaron +1320 segundos para coincidir con el video original. No hubo cotejo auditivo manual ni revisión visual completa. La transcripción contiene errores en nombres técnicos; este documento normaliza términos cuando el contexto es claro. No usar el texto bruto para copiar comandos.

La transcripción completa está en `../../transcripcion-drive/clase-002200-023100.md`; los segmentos con inicio y fin están en `../../transcripcion-drive/segmentos.json`. Son archivos locales fuera del repositorio.

## Recorrido del intervalo

| Momento del original | Contenido relevante |
| --- | --- |
| 22:00–33:27 | Contenedores efímeros, clúster, nodos, control plane y Pods. Un Pod puede contener varios contenedores; el ejemplo relaciona contenedores con auth, pagos, tickets y otros servicios. |
| 34:09–45:39 | Motivación: recuperación frente a fallos y escalabilidad según la carga. Explicación conceptual, no una configuración de autoscaling entregada. |
| 46:54–50:28 | `kubectl` como cliente que se comunica con la API del clúster. |
| 51:04–56:32 | Opciones locales: Kubernetes de Docker Desktop, Minikube y otras distribuciones. Permiten practicar antes del despliegue cloud. |
| 57:07–1:02:17 | Namespaces, namespace por defecto y consulta de Pods del sistema. |
| 1:02:55–1:14:44 | Manifiestos YAML: versión de API, tipo, metadata, especificaciones e imágenes. Aplicación de archivos, consulta, describe y exec. Ejemplos de uno y varios contenedores. |
| 1:15:21–1:17:13 | Un Pod aislado eliminado no se repone como un Deployment. El ejemplo de Pod suelto es didáctico. |
| 1:18:00–1:29:30 | Variables de entorno, Downward API, requests/limits de CPU y memoria, readiness y liveness. |
| 1:30:22–1:38:29 | DaemonSet: ejecución de Pods en los nodos correspondientes. Es ejemplo de otro controlador, no obligación de usarlo en cada microservicio. |
| 1:38:29–1:45:21 | Deployments como mecanismo habitual para la aplicación: réplicas, reposición de Pods y cambios declarativos del número de réplicas. |
| 1:47:14–1:51:14 | El docente se refiere a imágenes ya optimizadas y escaneadas. Introduce Services y selectores para acceder a los Pods. |
| 1:53:38–2:00:34 | Explicación de distribución de peticiones entre réplicas. |
| 2:01:24–2:09:50 | Inspección de Services y endpoints; evitar IP de Pod fija. Llamadas al nombre del Service y demostración de respuestas de distintas réplicas. ClusterIP es el tipo por defecto. |
| 2:11:00–2:15:46 | NodePort: dirección del nodo y puerto; particularidades de la URL de prueba que genera Minikube. |
| 2:16:21–2:21:03 | LoadBalancer en cloud y simulación local mediante túnel de Minikube. |
| 2:24:51–2:28:28 | Alcance del proyecto: trasladar los servicios existentes a Kubernetes, referenciar sus imágenes y desplegar en cloud. Anuncia un video corto con el ejemplo final. |
| 2:29:37–2:30:09 | Se menciona que están a día 14 y se propone entregar hasta el día 20. Por la fecha de la grabación corresponde al 20 de diciembre de 2026; confirmar el plazo vigente en la plataforma académica. |

## Alcance consolidado con Screencast

La clase de Drive aporta la base técnica. El [video posterior de Screencast](objetivos-clase-screencast.md) concreta la entrega: Deployments, sus Services, clúster cloud y presentación grabada de todo el equipo; el líder entrega integrantes y enlace.

No se requiere reescribir la aplicación ni añadir microservicios para copiar los nombres del ejemplo. Debemos adaptar Kubernetes a los componentes reales de EntradasYa. RabbitMQ del ejemplo posterior no convierte a RabbitMQ en requisito de esta aplicación.

Los escaneos e imágenes optimizadas **sí se mencionan en Drive (1:47:14)** como trabajo previo. No aparecen como una lista nueva de entregables en el fragmento de objetivos de Screencast. Pipelines, escaneos, imágenes optimizadas y Kubernetes están además expresamente incluidos por el usuario en el alcance.

## Aplicación a EntradasYa antes de implementar

1. Mantener la web y los siete servicios actuales: auth, events, orders, payments, tickets, notifications y checkin.
2. Preparar Deployments y Services con labels/selectors coherentes. Apuntar las llamadas internas a nombres DNS de Service y puertos reales.
3. Publicar las ocho imágenes en un registro accesible desde AKS; reutilizar el trabajo de optimización y seguridad existente tras verificarlo.
4. Configurar entorno, credenciales, recursos y sondas según cada componente. No copiar valores numéricos del ejemplo sin medir.
5. Mantener PostgreSQL y servicios internos sin exposición pública; la entrada web seguirá el patrón de LoadBalancer mostrado en Screencast. Revisar cómo Nginx enruta las APIs.
6. Resolver persistencia de PostgreSQL, imágenes subidas y PDF. Coordinar migraciones y datos de demostración antes de probar compra, emisión y checkin.
7. Verificar arranque, comunicación, recuperación de una réplica y flujo funcional desde la URL pública. Preparar evidencias para la grabación del equipo.

Estos puntos son decisiones y verificaciones de implementación derivadas del repositorio, no citas adicionales del docente. Aún no se ha preparado ni desplegado AKS.

## Precisiones para no trasladar simplificaciones a los manifiestos

- Un Deployment mantiene el número deseado de réplicas; el escalamiento automático por métricas requiere configurar un autoscaler, como [HPA](https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/). No se activa solo por crear un Deployment.
- [Readiness, liveness y startup](https://kubernetes.io/docs/concepts/workloads/pods/probes/) tienen finalidades diferentes: admisión de tráfico, recuperación de un contenedor no saludable y protección del arranque, respectivamente.
- Los [límites de CPU y memoria](https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/) no tienen el mismo efecto: CPU puede limitarse mediante throttling; exceder memoria puede provocar OOM. No asumir que ambos reinician el Pod de la misma forma.
- La analogía del 80 % de carga es didáctica; no demuestra que el Service esté configurado para medir CPU y cambiar de backend al llegar a ese porcentaje.
