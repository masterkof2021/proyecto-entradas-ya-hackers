"""Consulta precios publicos Azure sin autenticar ni enviar datos de la cuenta."""
import json
import sys
import time
import os
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[3] / '.media-tools'))
import requests
queries = {
    'node-d4sv3-eastus': "armRegionName eq 'eastus' and serviceName eq 'Virtual Machines' and armSkuName eq 'Standard_D4s_v3' and priceType eq 'Consumption'",
    'node-d4asv4-eastus': "armRegionName eq 'eastus' and serviceName eq 'Virtual Machines' and armSkuName eq 'Standard_D4as_v4' and priceType eq 'Consumption'",
    'node-d4sv4-eastus': "armRegionName eq 'eastus' and serviceName eq 'Virtual Machines' and armSkuName eq 'Standard_D4s_v4' and priceType eq 'Consumption'",
    'acr-basic': "armRegionName eq 'eastus' and serviceName eq 'Container Registry' and priceType eq 'Consumption'",
    'load-balancer': "armRegionName eq 'eastus' and serviceName eq 'Load Balancer' and priceType eq 'Consumption'",
    'public-ip': "armRegionName eq 'eastus' and serviceName eq 'Virtual Network' and priceType eq 'Consumption'",
    'disks': "armRegionName eq 'eastus' and serviceName eq 'Storage' and productName eq 'Standard SSD Managed Disks' and priceType eq 'Consumption'",
}
out={}
region=os.environ.get('PRICE_REGION','westus')
for name, query in queries.items():
    if os.environ.get('PRICE_QUERY') and name!=os.environ['PRICE_QUERY']: continue
    name=name.replace('eastus',region)
    query=query.replace('eastus',region)
    for attempt in range(4):
        r=requests.get('https://prices.azure.com/api/retail/prices',params={'$filter':query},timeout=45)
        if r.status_code!=429: break
        time.sleep(min(15, max(3, int(r.headers.get('Retry-After','5')))))
    if not r.ok:
        out[name]={'error':r.status_code}
        print(name, 'Tarifa no obtenida, HTTP',r.status_code,flush=True)
        continue
    items=r.json()['Items']
    rows=[]
    for i in items:
        if any(x in i.get('productName','') + i.get('skuName','') for x in ['Windows','Spot','Low Priority']): continue
        if name=='acr-basic' and 'Basic' not in i.get('skuName',''): continue
        if name=='public-ip' and 'IP' not in i.get('meterName',''): continue
        if name=='disks' and not any(x in i.get('skuName','') for x in ['E1 ', 'E2 ', 'E4 ', 'E6 ', 'E10 ']): continue
        rows.append({k:i.get(k) for k in ['productName','skuName','meterName','retailPrice','unitOfMeasure','currencyCode','armRegionName']})
    out[name]=rows
    print(name, json.dumps(rows,ensure_ascii=False),flush=True)
    time.sleep(3)
path=Path(f'.local/azure/prices-preflight-{region}.json')
path.parent.mkdir(parents=True,exist_ok=True)
path.write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf-8')
