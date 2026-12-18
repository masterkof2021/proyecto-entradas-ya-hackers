# Manifiestos de EntradasYa

La fuente declarativa está en [`scripts/azure/manifests.mjs`](../scripts/azure/manifests.mjs). Genera listas JSON nativas de Kubernetes, aceptadas por `kubectl apply -f`, en `.local/azure/rendered/`:

- `foundation.json`: namespace, ServiceAccount, configuración Nginx/PostgreSQL, Services, PVC, StatefulSet PostgreSQL y NetworkPolicies.
- `migrations.json`: seis Jobs de migración previos al arranque.
- `application.json`: ocho Deployments propios y Mailpit interno.
- `seed.json`: seed de cuentas de demostración únicamente si se solicita.

No contiene credenciales ni referencias `latest`. Exige diez referencias por digest en `IMAGES_FILE` y un `PUBLIC_URL` HTTPS. Ver la [guía Azure](../docs/despliegue-azure.md) antes de aplicar recursos.
