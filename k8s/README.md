# Manifiestos de EntradasYa

La fuente declarativa está en [`scripts/azure/manifests.mjs`](../scripts/azure/manifests.mjs). Genera listas JSON nativas de Kubernetes, aceptadas por `kubectl apply -f`, en `.local/azure/rendered/`:

- `namespace.json`: namespace y politica Pod Security; lo aplica el operador durante el bootstrap.
- `foundation.json`: ServiceAccount, configuracion Nginx/PostgreSQL, Services, PVC, StatefulSet PostgreSQL y NetworkPolicies; CI usa Writer solo en ese namespace.
- `migrations.json`: seis Jobs de migración previos al arranque.
- `application.json`: ocho Deployments propios y Mailpit interno.
- `seed.json`: seed de cuentas de demostración únicamente si se solicita.

No contiene credenciales ni referencias `latest`. Exige diez referencias por digest en `IMAGES_FILE` y un `PUBLIC_URL` HTTPS. Ver la [guía Azure](../docs/despliegue-azure.md) antes de aplicar recursos.
