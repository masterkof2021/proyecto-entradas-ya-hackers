#!/usr/bin/env bash
set -euo pipefail
: "${AKS_CONTEXT:?Indica el contexto AKS exacto}"
: "${PUBLIC_URL:?Indica el origen HTTPS}"
test "$(kubectl config current-context)" = "$AKS_CONTEXT" || { echo 'Contexto inesperado'; exit 1; }
node scripts/azure/manifests.mjs
dir=.local/azure/rendered
kubectl apply -f "$dir/foundation.json"
kubectl -n entradasya get secret entradasya-runtime web-tls >/dev/null
kubectl -n entradasya rollout status statefulset/postgres --timeout=600s
# Los Jobs tienen nombres estables. Solo reemplazar los de migracion, nunca PVC ni bases.
kubectl -n entradasya delete job --ignore-not-found migrate-auth migrate-events migrate-orders migrate-payments migrate-tickets migrate-checkin
kubectl apply -f "$dir/migrations.json"
for name in auth events orders payments tickets checkin; do
  kubectl -n entradasya wait --for=condition=complete "job/migrate-$name" --timeout=600s
done
# Los Pods terminados cuentan para el limite de este nodo academico.
# Conservar estado verificable y liberar Jobs antes de los rolling updates.
kubectl -n entradasya get jobs migrate-auth migrate-events migrate-orders migrate-payments migrate-tickets migrate-checkin -o json > .local/azure/migrations-status.json
kubectl -n entradasya delete job migrate-auth migrate-events migrate-orders migrate-payments migrate-tickets migrate-checkin
kubectl -n entradasya delete deployment certificate-bootstrap --ignore-not-found
if [ "${SEED_DEMO_AUTH:-false}" = true ]; then
  kubectl -n entradasya delete job seed-auth --ignore-not-found
  kubectl apply -f "$dir/seed.json"
  kubectl -n entradasya wait --for=condition=complete job/seed-auth --timeout=180s
  kubectl -n entradasya delete job seed-auth
fi
# Nginx resuelve los nombres al iniciar; aplicar todos los Services antes de la web.
kubectl apply -f "$dir/application.json"
for name in mailpit auth events orders payments tickets notifications checkin web; do
  kubectl -n entradasya rollout status "deployment/$name" --timeout=600s
done
# ConfigMap con subPath no se actualiza en contenedores existentes.
kubectl -n entradasya rollout restart deployment/web
kubectl -n entradasya rollout status deployment/web --timeout=300s
# El reconciliador Azure puede tardar en habilitar el listener 443 del LB.
# Esperar conectividad TLS real sin omitir certificados ni controles de cabeceras.
curl --fail --silent --show-error --retry 12 --retry-all-errors --retry-delay 5 --connect-timeout 5 --max-time 15 "$PUBLIC_URL/health" -o /dev/null
node scripts/security/verify-headers.mjs "$PUBLIC_URL"
kubectl -n entradasya get pods,services,pvc
