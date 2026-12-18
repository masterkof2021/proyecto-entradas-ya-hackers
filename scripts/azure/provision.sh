#!/usr/bin/env bash
# Ejecutar desde la raiz en Bash/WSL o Azure Cloud Shell. Crea recursos facturables.
set -euo pipefail
: "${AZURE_SUBSCRIPTION_ID:?Selecciona la suscripcion}"
: "${AZURE_LOCATION:?Selecciona una region con cuota}"
: "${AZURE_RESOURCE_GROUP:?Indica un grupo dedicado}"
: "${AKS_NAME:?Indica el nombre de AKS}"
: "${ACR_NAME:?Nombre global unico, solo letras y numeros}"
: "${AKS_VM_SIZE:?Selecciona un SKU disponible con al menos 4 GiB}"
: "${AKS_KUBERNETES_VERSION:?Version soportada en la region}"
: "${AKS_NODE_COUNT:=2}"
az account set --subscription "$AZURE_SUBSCRIPTION_ID"
export AZURE_LOCATION AKS_VM_SIZE
policy=$(az policy assignment list --scope "/subscriptions/$AZURE_SUBSCRIPTION_ID" --disable-scope-strict-match -o json)
export AKS_POLICY_JSON="$policy"
node --input-type=module -e 'for(const p of JSON.parse(process.env.AKS_POLICY_JSON)){const a=p.parameters?.listOfAllowedLocations?.value;if(Array.isArray(a) && !a.includes(process.env.AZURE_LOCATION)){console.error("Region no permitida por "+p.name+": "+a.join(", "));process.exit(1)}}'
unset AKS_POLICY_JSON
# Preflight antes de crear ACR u otros recursos facturables. Las cuotas regionales
# y de familia son independientes; una cuota positiva no implica SKU disponible.
if ! [[ "$AKS_NODE_COUNT" =~ ^[0-9]+$ ]] || [ "$AKS_NODE_COUNT" -lt 1 ]; then
  echo 'Cantidad de nodos invalida.' >&2; exit 1
fi
if [ "$AKS_NODE_COUNT" -eq 1 ] && [ "${AKS_VALIDATED_SINGLE_NODE_LAB:-false}" != true ]; then
  echo 'Un nodo es solo para laboratorio y requiere validacion ARM satisfactoria de esta configuracion. Usar AKS_VALIDATED_SINGLE_NODE_LAB=true despues de validarla.' >&2; exit 1
fi
sku=$(az vm list-skus --location "$AZURE_LOCATION" --resource-type virtualMachines --size "$AKS_VM_SIZE" --all -o json)
export AKS_SKUS_JSON="$sku"
family=$(node --input-type=module -e 'const s=JSON.parse(process.env.AKS_SKUS_JSON).find(s=>s.name===process.env.AKS_VM_SIZE); if(!s || s.restrictions?.some(r=>r.type==="Location")){console.error("SKU no disponible para esta suscripcion/region");process.exit(1)};const c=Number(s.capabilities.find(c=>c.name==="vCPUs")?.value);if(c<4 || /^Standard_B/i.test(s.name)){console.error("SKU incompatible con pool de sistema");process.exit(1)};console.log(s.family)')
cores=$(node --input-type=module -e 'const s=JSON.parse(process.env.AKS_SKUS_JSON).find(s=>s.name===process.env.AKS_VM_SIZE);console.log(s.capabilities.find(c=>c.name==="vCPUs").value)')
unset AKS_SKUS_JSON
usages=$(az vm list-usage --location "$AZURE_LOCATION" -o json)
export AKS_USAGE_JSON="$usages" AKS_FAMILY="$family" AKS_REQUIRED_CORES=$((cores * AKS_NODE_COUNT))
node --input-type=module -e 'const rows=JSON.parse(process.env.AKS_USAGE_JSON);for(const key of ["cores",process.env.AKS_FAMILY]){const r=rows.find(r=>r.name.value.toLowerCase()===key.toLowerCase());if(!r || Number(r.limit)-Number(r.currentValue)<Number(process.env.AKS_REQUIRED_CORES)){console.error("Cuota insuficiente: "+key+"; se requieren "+process.env.AKS_REQUIRED_CORES+" vCPU libres");process.exit(1)}}'
unset AKS_USAGE_JSON AKS_FAMILY AKS_REQUIRED_CORES
az group create --name "$AZURE_RESOURCE_GROUP" --location "$AZURE_LOCATION" --output none
if ! az acr show -g "$AZURE_RESOURCE_GROUP" -n "$ACR_NAME" --output none 2>/dev/null; then
  az acr create -g "$AZURE_RESOURCE_GROUP" -n "$ACR_NAME" --sku Basic --admin-enabled false --output none
fi
if ! az aks show -g "$AZURE_RESOURCE_GROUP" -n "$AKS_NAME" --output none 2>/dev/null; then
  az aks create -g "$AZURE_RESOURCE_GROUP" -n "$AKS_NAME" --location "$AZURE_LOCATION" \
    --kubernetes-version "$AKS_KUBERNETES_VERSION" --node-count "$AKS_NODE_COUNT" --node-vm-size "$AKS_VM_SIZE" \
    --tier free --enable-managed-identity --enable-aad --enable-azure-rbac --disable-local-accounts \
    --network-plugin azure --network-plugin-mode overlay --network-policy calico \
    --generate-ssh-keys --attach-acr "$ACR_NAME" --output none
fi
az aks get-credentials -g "$AZURE_RESOURCE_GROUP" -n "$AKS_NAME" --context "$AKS_NAME"
echo 'Infraestructura creada. Asignar acceso RBAC y preparar secretos/TLS antes de desplegar.'
