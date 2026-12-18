#!/usr/bin/env bash
# Ejecutar una vez con permisos de asignacion de roles. No usa client secrets.
set -euo pipefail
: "${AZURE_RESOURCE_GROUP:?}"
: "${AKS_NAME:?}"
: "${ACR_NAME:?}"
repo=masterkof2021/proyecto-entradas-ya-hackers
identity=entradasya-github
az identity create -g "$AZURE_RESOURCE_GROUP" -n "$identity" --output none
principal=$(az identity show -g "$AZURE_RESOURCE_GROUP" -n "$identity" --query principalId -o tsv)
owner_id=$(gh api "repos/$repo" --jq '.owner.id')
repo_id=$(gh api "repos/$repo" --jq '.id')
subject="repo:masterkof2021@${owner_id}/proyecto-entradas-ya-hackers@${repo_id}:environment:security-staging"
az identity federated-credential create -g "$AZURE_RESOURCE_GROUP" --identity-name "$identity" \
  --name github-security-staging --issuer https://token.actions.githubusercontent.com \
  --subject "$subject" --audiences api://AzureADTokenExchange --output none
aks=$(az aks show -g "$AZURE_RESOURCE_GROUP" -n "$AKS_NAME" --query id -o tsv)
acr=$(az acr show -g "$AZURE_RESOURCE_GROUP" -n "$ACR_NAME" --query id -o tsv)
az role assignment create --assignee-object-id "$principal" --assignee-principal-type ServicePrincipal --role 'Azure Kubernetes Service Cluster User Role' --scope "$aks" --output none
az role assignment create --assignee-object-id "$principal" --assignee-principal-type ServicePrincipal --role 'Azure Kubernetes Service RBAC Writer' --scope "$aks/namespaces/entradasya" --output none
az role assignment create --assignee-object-id "$principal" --assignee-principal-type ServicePrincipal --role AcrPush --scope "$acr" --output none
az identity show -g "$AZURE_RESOURCE_GROUP" -n "$identity" --query '{AZURE_CLIENT_ID:clientId,AZURE_TENANT_ID:tenantId}'
echo 'Identidad limitada a este ACR y AKS dedicado. Proteger environment security-staging y permitir solo main.'
