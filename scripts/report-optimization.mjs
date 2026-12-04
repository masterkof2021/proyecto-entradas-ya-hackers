import {readFileSync,writeFileSync} from 'node:fs';
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const baseline=read('.local/docker/benchmark-baseline.json');
const optimized=read('.local/docker/benchmark-optimized.json');
const security=read('.local/docker/security/summary.json');
const verification=read('.local/docker/verification.json');
const mb=value=>(value/1e6).toFixed(1);
const dateLabel=new Intl.DateTimeFormat('es-BO',{dateStyle:'long',timeZone:'America/La_Paz'}).format(new Date(optimized.date));
const rows=optimized.services.map(item=>{
  const before=baseline.services.find(x=>x.name===item.name);
  const scan=security.summary.find(x=>x.service===item.name);
  return {service:item.name,before,after:item,scan};
});
const sizes=rows.map(r=>`| ${r.service} | ${mb(r.before.imageBytes)} | ${mb(r.after.imageBytes)} | ${mb(r.scan.uncompressedLayerBytes)} | ${mb(r.scan.compressedLayerBytes)} | ${(100*(1-r.after.imageBytes/r.before.imageBytes)).toFixed(1)}% |`).join('\n');
const times=rows.map(r=>`| ${r.service} | ${r.before.startupMedianMs} | ${r.after.startupMedianMs} | ${r.after.processStartupMs??'Nginx'} | ${r.after.healthMedianMs.toFixed(2)} |`).join('\n');
const cves=rows.map(r=>`| ${r.service} | ${r.scan.CRITICAL} | ${r.scan.HIGH} | ${r.scan.MEDIUM} | ${r.scan.LOW} |`).join('\n');
const snapshot={baseline,optimized,security,verification};
writeFileSync('docs/mediciones-optimizacion.json',JSON.stringify(snapshot,null,2)+'\n');
const report=`# Optimizacion de las ocho imagenes EntradasYa

Medicion del ${dateLabel}, Windows, Docker Desktop con motor Linux y almacenamiento containerd. Artefactos comprobados en [mediciones-optimizacion.json](mediciones-optimizacion.json). Se revisaron los subtitulos del [video de clase, 0:41:41 a 2:31:20](https://www.youtube.com/watch?v=tjuETFVfh-I&t=2501s).

## Resultado medido

Las ocho imagenes usan las etiquetas eya-win-SERVICIO:local y los contenedores eya-win-SERVICIO, siguiendo el material Docker Windows. Las imagenes anteriores quedan etiquetadas eya-win-SERVICIO:baseline. El cambio de nombres conserva los mismos identificadores y las mediciones originales de optimizacion; la verificacion funcional tiene su propia fecha en el archivo de evidencia. PostgreSQL 16 y Mailpit 1.33.1 tienen los alias eya-win-postgres:local y eya-win-mailpit:local.

| Servicio | Docker antes MB | Docker despues MB | Capas descomprimidas MB | Capas comprimidas MB | Reduccion local |
| --- | ---: | ---: | ---: | ---: | ---: |
${sizes}

Los MB son decimales. La columna Docker usa la misma propiedad image inspect .Size antes y despues. En este equipo containerd conserva tanto contenido comprimido como descomprimido; por eso el valor local se aproxima a la suma de ambas columnas de capas. Las capas comprimidas se midieron en el archivo OCI exportado, sin incluir manifiestos y firmas. Son el volumen aproximado de transferencia de la imagen; las capas compartidas se reutilizan. Las capas descomprimidas corresponden al sistema de archivos de la imagen y no incluyen volumenes de datos.

Esta distincion evita presentar el tamano comprimido como si fuera el espacio local mostrado por Docker Desktop. La web queda por debajo de 20 MB locales. Los backends mantienen Node.js y sus bibliotecas: su runtime descomprimido es mayor que 20 MB. El binario de Node usado ya ocupa alrededor de 52 MB descomprimidos. Prometer 5 o 20 MB para esta misma aplicacion con ese runtime incluido seria incorrecto. Las tecnicas AOT del ejemplo .NET del video no convierten automaticamente una aplicacion Node en un binario nativo equivalente.

## Arranque y respuesta

| Servicio | Antes: HTTP listo ms | Despues: HTTP listo ms | Inicio proceso Node ms | Respuesta salud ms |
| --- | ---: | ---: | ---: | ---: |
${times}

Se hicieron tres reinicios por servicio y se muestra la mediana. El cronometro HTTP empieza antes de invocar docker start y termina al recibir el primer /health HTTP 200. Incluye CLI, motor Docker, inicio del proceso y la verificacion real de PostgreSQL, carpeta o SMTP. Las dependencias estaban disponibles y la imagen ya estaba descargada. La carga inicial del motor, descargar imagenes y crear las bases de una instalacion nueva no estan incluidos. Los resultados son observaciones de este equipo, no una garantia de latencia para otros equipos.

El inicio del proceso Node se registra como startupMs al escuchar, despues de pasar la comprobacion de dependencias. Cada servicio recibe 20 consultas de salud para calcular la mediana de respuesta. El benchmark conserva los tiempos individuales en el JSON. El lanzador inicia los backends independientes en paralelo y luego inicia Nginx.

## Tecnicas aplicadas

1. Tres etapas: compilacion, preparacion del runtime y una imagen final FROM scratch. La etapa de compilacion contiene npm/esbuild/GCC cuando corresponden; la etapa final contiene exclusivamente ejecutables, bibliotecas dinamicas necesarias, certificados y artefactos de la aplicacion.
2. Runtime Node de Alpine y Nginx de Alpine. Se copian las bibliotecas requeridas por ldd. La imagen final no contiene BusyBox, shell, apk, npm, compiladores ni TypeScript. Las bases de construccion se fijan por digest y se aplican actualizaciones de seguridad del repositorio de Alpine al preparar el runtime.
3. Bundle ESM minificado por backend, con tree shaking. Solo events incluye sharp y sus dependencias nativas musl; solo tickets incluye los datos de fuentes de PDFKit. La web contiene React compilado, Nginx y un comprobador HTTP estatico pequeno.
4. OpenAPI y sus 31 validadores se compilan durante el build. Se conservan las validaciones de entrada y de respuestas entre servicios. El build compara los validadores generados con Ajv para un conjunto de valores validos e invalidos; la verificacion integral prueba tambien roles inyectados y cantidades invalidas. No se interpreta YAML ni se compila el esquema al iniciar cada contenedor.
5. Migraciones ejecutadas en el mismo proceso para la demo local, sin una cadena de shell y procesos Node. En produccion se dispone del comando migrate para ejecutarlas antes del despliegue. Las cuentas ficticias se crean solo al habilitar SEED_DEMO_AUTH=1.
6. Contexto de construccion reducido con .dockerignore, dependencias npm por lockfile, cache BuildKit de npm y copias limitadas a los archivos necesarios. Los metadatos de paquetes realmente incluidos se conservan para el escaner, sin conservar los gestores de paquetes.
7. Contenedores sin root, sistema de archivos de solo lectura, cap-drop=ALL, no-new-privileges, /tmp temporal y limites de memoria, CPU y procesos. Los unicos datos persistentes de la aplicacion son los volumenes de portadas y PDF; las bases y el correo siguen en sus contenedores de apoyo.

## Analisis de vulnerabilidades

Se utilizo Trivy 0.77.0 con su base de vulnerabilidades descargada previamente. Cada imagen se exporto a un archivo local y el analisis se ejecuto con --network none, sin socket Docker. No se subieron imagenes ni SBOM privados. Se analizaron los paquetes Alpine y, en backends, las bibliotecas Node identificadas en los metadatos del bundle.

| Servicio | Criticas | Altas | Medias | Bajas |
| --- | ---: | ---: | ---: | ---: |
${cves}

El primer analisis encontro cuatro hallazgos altos por imagen relacionados con OpenSSL 3.5.9. Se actualizo a 3.5.10 y se repitio el analisis. Los conteos anteriores reflejan la base y los paquetes identificados en la fecha de la prueba; no certifican ausencia de vulnerabilidades futuras ni sustituyen una auditoria del codigo.

Docker Scout fue bloqueado por la revision automatica porque podia enviar metadatos del proyecto privado a un servicio externo. Se completo la alternativa local sin red. No hace falta autorizar esa transferencia para repetir el analisis local.

## Repetir las comprobaciones

Desde PowerShell en la raiz, con Docker Desktop iniciado:

\x60\x60\x60powershell
node scripts/docker-local.mjs build
node scripts/docker-local.mjs start
node scripts/verify-docker.mjs
node scripts/benchmark-docker.mjs optimized
node scripts/scan-docker-local.mjs --update-db
node scripts/report-optimization.mjs
docker image ls --filter "reference=eya-win-*:local"
\x60\x60\x60

--update-db descarga solamente la base publica, sin montar el proyecto durante esa descarga. Los escaneos posteriores se ejecutan sin red. Los reportes detallados quedan en .local/docker/security/. Para repetir solo el analisis sin actualizar la base, omitir --update-db.

La referencia inicial se midio antes de cambiar las imagenes. No ejecutar benchmark baseline sobre las imagenes optimizadas si se quiere conservar esa comparacion. Los reinicios de benchmark interrumpen brevemente cada servicio y conservan los datos.

## Despliegue y limites de alcance

INICIAR-DOCKER.cmd mantiene la demo local en http://localhost:18080 y Mailpit en http://localhost:18025. DETENER-DOCKER.cmd conserva datos e imagenes. Los ocho servicios siguen teniendo su Dockerfile y se ejecutan con Docker CLI sin Compose.

Las imagenes finales arrancan con usuarios node o nginx y sin shell. Para diagnosticar usar docker logs, los chequeos HTTP y las herramientas del host; docker exec sh no esta disponible.

Para un despliegue real usar secretos propios, ejecutar la migracion como trabajo previo (por ejemplo, docker run --rm --network RED --env-file ARCHIVO eya-win-auth:local migrate), deshabilitar MIGRATE_ON_START y SEED_DEMO_AUTH y montar los volumenes necesarios. No reutilizar los archivos de entorno de la clase. Los mismos controles de solo lectura, capacidades y limites del lanzador deben trasladarse al entorno de despliegue.

Esta tarea optimiza y endurece el empaquetado de la aplicacion existente. La aplicacion sigue simulando pagos y correos. Su autenticacion heredada usa MD5, que debe sustituirse por un algoritmo adecuado para contrasenas antes de atender usuarios reales. Un resultado de cero CVE de dependencias no valida esa decision de codigo ni convierte la demo en una plataforma comercial auditada.

Los paquetes Alpine reciben parches durante la construccion; una reconstruccion posterior puede producir nuevos IDs y medidas. El inventario y los IDs verificados se registran en el JSON para identificar exactamente los artefactos medidos.

Referencias tecnicas: [Docker multi-stage](https://docs.docker.com/build/building/multi-stage/), [variantes oficiales de Node](https://github.com/nodejs/docker-node), [validadores standalone de Ajv](https://ajv.js.org/standalone.html), [Trivy sin conexion](https://trivy.dev/docs/latest/advanced/air-gap/).
`;
writeFileSync('docs/optimizacion-docker.md',report);
console.log('Informe y mediciones guardados en docs/.');
