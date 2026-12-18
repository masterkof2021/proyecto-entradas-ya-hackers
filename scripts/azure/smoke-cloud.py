"""Prueba real de laboratorio: crea datos demo, compra simulada y primer/segundo ingreso."""
import base64, hashlib, io, json, os, re, subprocess, sys, uuid
from pathlib import Path
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse
root=Path(__file__).resolve().parents[2]
sys.path[:0]=[str(root/'.local/azure/certbot'),str(root/'.local/azure/test-tools')]
import requests
from pypdf import PdfReader
base=os.environ['PUBLIC_URL'].rstrip('/')
parsed=urlparse(base)
if parsed.scheme!='https' or not parsed.hostname.endswith('.cloudapp.azure.com') or parsed.path: raise ValueError('Usar origen HTTPS Azure del laboratorio')
results=[]
def call(method,path,body=None,token=None,key=None,expected=200,binary=False):
    if not path.startswith('/') or path.startswith('//'): raise ValueError('Ruta relativa requerida')
    headers={}
    if token: headers['Authorization']='Bearer '+token
    if key: headers['Idempotency-Key']=key
    response=requests.request(method,base+path,json=body,headers=headers,timeout=35,allow_redirects=False)
    if response.status_code!=expected: raise AssertionError(f'{method} {path}: HTTP {response.status_code}, esperado {expected}')
    return response.content if binary else response.json()

call('GET','/health'); results.append('HTTPS y salud')
email='cliente-aks-'+uuid.uuid4().hex[:12]+'@example.test'
password=uuid.uuid4().hex
call('POST','/api/auth/register',{'name':'Cliente prueba AKS','email':email,'password':password},expected=201)
client=call('POST','/api/auth/login',{'email':email,'password':password})
organizer=call('POST','/api/auth/login',{'email':'organizador@example.test','password':'demo-entradasya'})
gate=call('POST','/api/auth/login',{'email':'portero@example.test','password':'demo-entradasya'})
results.append('Registro y login de los tres roles')
upload=call('POST','/api/events/images',{'content':base64.b64encode((root/'web/public/eventos-demo/coldplay.webp').read_bytes()).decode('ascii')},organizer['token'],expected=201)
cover=call('GET',upload['imagePath'],binary=True)
assert cover[:4]==b'RIFF' and cover[8:12]==b'WEBP'
results.append('Portada subida y optimizada a WebP')
event=call('POST','/api/events',{'name':'Verificacion AKS '+datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M'),'date':(datetime.now(timezone.utc)+timedelta(days=10)).isoformat(),'venue':'Laboratorio equipo Hackers','imageUrl':base+upload['imagePath'],'description':'Datos de demostracion generados para validar el despliegue Azure.'},organizer['token'],expected=201)
sector=call('POST',f'/api/events/{event["id"]}/sectors',{'name':'General','unitPriceMinor':7500,'capacity':6},organizer['token'],expected=201)
call('PUT',f'/api/events/{event["id"]}/status',{'status':'published'},organizer['token'])
call('GET',f'/api/events/{event["id"]}'); results.append('Crear evento, sector y publicar')
key=str(uuid.uuid4())
purchase={'eventId':event['id'],'sectorId':sector['id'],'quantity':1,'recipientEmail':email,'paymentCode':'1234'}
order=call('POST','/api/orders',purchase,client['token'],key)
assert order['status']=='paid' and order['notificationStatus']=='sent' and order['ticketStatus']=='ready', 'Compra no completo todos sus pasos'
assert call('POST','/api/orders',purchase,client['token'],key)['id']==order['id']
results.append('Compra aprobada, correo SMTP confirmado e idempotencia')
declined=call('POST','/api/orders',{**purchase,'paymentCode':'0000'},client['token'],str(uuid.uuid4()),expected=422)
assert declined['code']=='PAYMENT_DECLINED'
assert call('GET','/api/orders/'+declined['orderId'],token=client['token'])['status']=='rejected'
results.append('Pago rechazado sin emitir entrada')
tickets=call('GET','/api/tickets',token=client['token'])['items']
assert not any(t['orderId']==declined['orderId'] for t in tickets)
ticket=next(t for t in tickets if t['orderId']==order['id'])
pdf=call('GET',ticket['pdfUrl'],token=client['token'],binary=True)
assert pdf.startswith(b'%PDF-')
text='\n'.join(p.extract_text() for p in PdfReader(io.BytesIO(pdf)).pages)
codes=re.findall(r'(?m)^([A-Za-z0-9_-]{32})\s*$',text)
assert codes, 'No se encontro el codigo impreso de la entrada'
results.append('PDF descargado y codigo QR impreso recuperado')
first=call('POST','/api/checkins',{'eventId':event['id'],'code':codes[-1]},gate['token'])
second=call('POST','/api/checkins',{'eventId':event['id'],'code':codes[-1]},gate['token'])
assert first['allowed'] is True and second['allowed'] is False and second['reason']=='ALREADY_USED'
count=call('GET',f'/api/checkins/{event["id"]}/count',token=gate['token'])
assert count['admittedCount']==1; results.append('Primer ingreso aceptado y repetido rechazado')
if os.environ.get('VERIFY_PERSISTENCE')=='true':
    for service in ['tickets','events','auth']:
        subprocess.run(['kubectl','-n','entradasya','rollout','restart','deployment/'+service],check=True)
        subprocess.run(['kubectl','-n','entradasya','rollout','status','deployment/'+service,'--timeout=300s'],check=True)
    assert call('GET',f'/api/events/{event["id"]}')['id']==event['id']
    recovered=call('GET',ticket['pdfUrl'],token=client['token'],binary=True)
    assert hashlib.sha256(recovered).digest()==hashlib.sha256(pdf).digest()
    assert hashlib.sha256(call('GET',upload['imagePath'],binary=True)).digest()==hashlib.sha256(cover).digest()
    assert call('GET',f'/api/checkins/{event["id"]}/count',token=gate['token'])['admittedCount']==1
    call('POST','/api/auth/login',{'email':email,'password':password})
    results.append('Reposicion de Pods y persistencia de evento, PDF, usuario y checkin')
out={'target':base,'checkedAt':datetime.now(timezone.utc).isoformat(),'passed':True,'checks':results,'eventId':event['id'],'orderId':order['id'],'ticketId':ticket['id'],'pdfBytes':len(pdf)}
path=root/'.local/azure/smoke-cloud.json'
path.write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps(out,ensure_ascii=False,indent=2))
