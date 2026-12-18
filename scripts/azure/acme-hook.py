"""Hook Certbot: publica un token publico HTTP-01 en un ConfigMap temporal."""
import os, sys, json, subprocess, time, urllib.request
ns='entradasya'
token=os.environ['CERTBOT_TOKEN']
if not all(c.isalnum() or c in '-_' for c in token): raise ValueError('Token invalido')
cleanup=len(sys.argv)>1 and sys.argv[1]=='cleanup'
doc={'apiVersion':'v1','kind':'ConfigMap','metadata':{'name':'acme-challenge','namespace':ns},'data':({'placeholder':'not-a-token'} if cleanup else {token:os.environ['CERTBOT_VALIDATION']})}
subprocess.run(['kubectl','apply','--server-side','--force-conflicts','-f','-'],input=json.dumps(doc),text=True,check=True,capture_output=True)
if not cleanup:
    url='http://'+os.environ['CERTBOT_DOMAIN']+'/.well-known/acme-challenge/'+token
    for attempt in range(60):
        try:
            with urllib.request.urlopen(url,timeout=10) as response:
                if response.read().decode().strip()==os.environ['CERTBOT_VALIDATION']:
                    print('HTTP-01 publicado y comprobado',flush=True)
                    break
        except Exception:
            pass
        if attempt%6==0: print('Esperando actualizacion del ConfigMap HTTP-01...',flush=True)
        time.sleep(5)
    else: raise RuntimeError('El token HTTP-01 no es accesible; no solicitar validacion ACME')
