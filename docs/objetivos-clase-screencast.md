# Objetivos del proyecto final según la grabación

Fuente: https://app.screencast.com/DqDHOm2bEeFsS?conversation=66RZvuHomajMItiw9k4Vio

Transcripción automática en español obtenida mediante Descript. Marcas temporales aproximadas; no se realizó cotejo auditivo manual.

## Requisitos expresados por el docente

- 28:11–28:41: reproducir el despliegue demostrado, adaptándolo a los servicios de la aplicación propia (menciona Ticket, Payment y Auth como ejemplos).
- 28:41–29:05: cada Deployment debe contar con su Service. Elegir ClusterIP, LoadBalancer o NodePort según la exposición necesaria.
- 29:05–29:40: configurar los archivos de Deployment de Kubernetes, aprovisionar un clúster en Azure, Amazon o Google y crear los Services. Grabar una presentación con todo el equipo; el líder realiza la entrega.
- 29:44, continuación inmediata del intervalo solicitado: entregar la lista de integrantes y el enlace del video.

## Contexto de la demostración

- 04:54–05:48: desplegar mediante Deployments, evitando Pods sueltos como mecanismo de despliegue.
- 10:05–10:25: usar imágenes ya publicadas en un registro; Kubernetes no realiza la compilación.
- 17:17–21:25: mantener los servicios internos y la base de datos sin exposición pública; exponer la entrada web. La demostración utiliza ClusterIP para servicios internos y LoadBalancer para el frontend.

## Ampliaciones solicitadas por el usuario

Pipelines, escaneos de seguridad e imágenes optimizadas se añaden al alcance por solicitud del usuario. Kubernetes también fue solicitado por el usuario y coincide con el requisito explícito del docente. No atribuir los tres primeros puntos al fragmento de objetivos del docente.

Actualización tras revisar la clase de Drive: en 1:47:14 el docente menciona imágenes optimizadas y escaneos de seguridad como trabajo previo. Consultar el [contexto completo de Drive](contexto-clase-drive.md). La distinción anterior corresponde únicamente al fragmento de objetivos de Screencast.

## Aplicación al repositorio

Preparar los Deployments y Services de la web y los siete servicios existentes, publicar sus imágenes y desplegar en un clúster de Azure. Resolver además la configuración y persistencia de PostgreSQL, archivos y PDF según las dependencias reales de EntradasYa. Esto último es una necesidad de implementación por verificar, no una cita del docente.
