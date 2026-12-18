"""Emite/renueva TLS con consentimiento del propietario, sin enviar claves privadas."""
import os, sys, subprocess
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'.local/azure/certbot'))
from certbot.main import main
domain=os.environ['AZURE_PUBLIC_HOST']
if not domain.endswith('.cloudapp.azure.com') or '/' in domain: raise ValueError('Dominio Azure invalido')
if os.environ.get('LETSENCRYPT_TOS_ACCEPTED')!='true': raise RuntimeError('El propietario debe autorizar las condiciones de Lets Encrypt')
hook=root/'scripts/azure/acme-hook.py'
command=subprocess.list2cmdline([sys.executable,str(hook)])
base=root/'.local/azure/certificates'
args=['certonly','--manual','--preferred-challenges','http','--manual-auth-hook',command,'--manual-cleanup-hook',command+' cleanup','--agree-tos','--register-unsafely-without-email','--non-interactive','--cert-name','entradasya','-d',domain,'--config-dir',str(base/'config'),'--work-dir',str(base/'work'),'--logs-dir',str(base/'logs')]
raise SystemExit(main(args))
