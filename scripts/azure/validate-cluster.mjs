// Genera una plantilla para ARM validate; no crea ningun cluster.
import { mkdirSync, writeFileSync } from 'node:fs';
const count = Number(process.env.PREFLIGHT_NODE_COUNT ?? 1);
const location = process.env.PREFLIGHT_LOCATION ?? 'westus';
const vmSize = process.env.PREFLIGHT_SKU ?? 'Standard_D4as_v4';
if (![1,2].includes(count)) throw new Error('Validar uno o dos nodos');
mkdirSync('.local/azure', { recursive: true });
const template = {
  $schema: 'https://schema.management.azure.com/schemas/2019-04-01/deploymentTemplate.json#', contentVersion: '1.0.0.0',
  resources: [{
    type: 'Microsoft.ContainerService/managedClusters', apiVersion: '2025-02-01', name: 'aks-entradasya-dev', location,
    sku: { name: 'Base', tier: 'Free' }, identity: { type: 'SystemAssigned' },
    properties: {
      dnsPrefix: 'entradasya-dev', enableRBAC: true, disableLocalAccounts: true,
      aadProfile: { managed: true, enableAzureRBAC: true },
      agentPoolProfiles: [{ name: 'system', count, vmSize, osType: 'Linux', osSKU: 'Ubuntu', osDiskSizeGB: 32, osDiskType: 'Managed', type: 'VirtualMachineScaleSets', mode: 'System', maxPods: 30 }],
      networkProfile: { networkPlugin: 'azure', networkPluginMode: 'overlay', networkPolicy: 'calico', loadBalancerSku: 'standard', outboundType: 'loadBalancer', serviceCidr: '10.0.0.0/16', dnsServiceIP: '10.0.0.10', podCidr: '10.244.0.0/16' },
    },
  }],
};
writeFileSync(process.env.PREFLIGHT_OUTPUT ?? '.local/azure/cluster-validation.json', JSON.stringify(template,null,2));
console.log(`Plantilla de validacion ${count} nodo(s), sin despliegue.`);
