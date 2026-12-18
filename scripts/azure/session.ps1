param([ValidateSet('start','stop','status')][string]$Action='status')
$ErrorActionPreference='Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Set-Location -LiteralPath $projectRoot
$cluster='aks-entradasya-dev'
$resourceGroup='rg-entradasya-dev'
$subscription=$env:AZURE_SUBSCRIPTION_ID
if (-not $subscription) {
  $subscription = & az account show --query id -o tsv
  if ($LASTEXITCODE -ne 0 -or -not $subscription) { throw 'Iniciar sesion Azure y seleccionar la suscripcion del proyecto.' }
}
$publicUrl='https://entradasya-207ae2e2-dev.spaincentral.cloudapp.azure.com'
function Azure([string[]]$Arguments) {
  & az @Arguments
  if ($LASTEXITCODE -ne 0) { throw 'Azure CLI fallo; revisar el mensaje anterior.' }
}
Azure -Arguments @('account','set','--subscription',$subscription)
if ($Action -eq 'start') {
  $state = & az aks show -g $resourceGroup -n $cluster --query powerState.code -o tsv
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo consultar el AKS existente.' }
  if ($state -ne 'Running') { Azure -Arguments @('aks','start','-g',$resourceGroup,'-n',$cluster,'--output','none') }
  $env:KUBECONFIG=Join-Path $projectRoot '.local/azure/kubeconfig'
  $env:PATH="$(Join-Path $projectRoot '.local/azure/bin');$env:PATH"
  Azure -Arguments @('aks','get-credentials','-g',$resourceGroup,'-n',$cluster,'--file',$env:KUBECONFIG,'--context',$cluster,'--overwrite-existing')
  & (Join-Path $projectRoot '.local/azure/bin/kubelogin.exe') convert-kubeconfig -l azurecli --kubeconfig $env:KUBECONFIG
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo preparar kubelogin.' }
  Write-Host "AKS encendido. Verificar salud y abrir $publicUrl"
} elseif ($Action -eq 'stop') {
  Azure -Arguments @('aks','stop','-g',$resourceGroup,'-n',$cluster,'--output','none')
  $state = & az aks show -g $resourceGroup -n $cluster --query powerState.code -o tsv
  if ($state -ne 'Stopped') { throw "El cluster aun no confirmo Stopped: $state" }
  Write-Host 'AKS detenido: computo desasignado. Discos, ACR y recursos de red conservados pueden seguir generando cargos.'
}
Azure -Arguments @('aks','show','-g',$resourceGroup,'-n',$cluster,'--query','{power:powerState.code,provisioning:provisioningState,version:kubernetesVersion}','-o','json')
