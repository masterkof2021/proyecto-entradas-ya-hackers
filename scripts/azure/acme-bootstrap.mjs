// Servidor temporal solo para HTTP-01; nunca expone APIs o credenciales por HTTP.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { stringify } from 'yaml';
const images = JSON.parse(readFileSync(process.env.IMAGES_FILE ?? '.local/azure/images.json', 'utf8'));
const label = process.env.AZURE_DNS_LABEL;
if (!/^[a-z][a-z0-9-]{2,50}$/.test(label ?? '')) throw new Error('AZURE_DNS_LABEL invalido');
if (!/@sha256:[a-f0-9]{64}$/.test(images.web ?? '')) throw new Error('Necesita la imagen web aprobada por digest');
const ns = 'entradasya';
const meta = name => ({ name, namespace: ns });
const config = `server {
  listen 8080;
  server_name _;
  server_tokens off;
  location = /health { return 200 'ok'; }
  location ^~ /.well-known/acme-challenge/ { root /acme; default_type text/plain; }
  location / { return 404; }
}`;
const items = [
  { apiVersion:'v1',kind:'Namespace',metadata:{name:ns,labels:{'pod-security.kubernetes.io/enforce':'restricted'}} },
  { apiVersion:'v1',kind:'ConfigMap',metadata:meta('acme-nginx'),data:{'default.conf':config} },
  { apiVersion:'v1',kind:'ConfigMap',metadata:meta('acme-challenge'),data:{placeholder:'not-a-token'} },
  { apiVersion:'apps/v1',kind:'Deployment',metadata:meta('certificate-bootstrap'),spec:{replicas:1,selector:{matchLabels:{app:'certificate-bootstrap'}},template:{metadata:{labels:{app:'certificate-bootstrap'}},spec:{automountServiceAccountToken:false,securityContext:{runAsNonRoot:true,runAsUser:10101,runAsGroup:10101,fsGroup:10101,seccompProfile:{type:'RuntimeDefault'}},containers:[{name:'nginx',image:images.web,imagePullPolicy:'Always',ports:[{containerPort:8080}],securityContext:{allowPrivilegeEscalation:false,readOnlyRootFilesystem:true,capabilities:{drop:['ALL']}},resources:{requests:{cpu:'25m',memory:'32Mi'},limits:{cpu:'100m',memory:'64Mi'}},readinessProbe:{httpGet:{path:'/health',port:8080}},livenessProbe:{httpGet:{path:'/health',port:8080}},volumeMounts:[{name:'config',mountPath:'/etc/nginx/default.conf',subPath:'default.conf',readOnly:true},{name:'challenge',mountPath:'/acme/.well-known/acme-challenge',readOnly:true},{name:'tmp',mountPath:'/tmp'}]}],volumes:[{name:'config',configMap:{name:'acme-nginx'}},{name:'challenge',configMap:{name:'acme-challenge'}},{name:'tmp',emptyDir:{sizeLimit:'16Mi'}}]}}}},
  { apiVersion:'v1',kind:'Service',metadata:{...meta('web'),annotations:{'service.beta.kubernetes.io/azure-dns-label-name':label}},spec:{type:'LoadBalancer',selector:{app:'certificate-bootstrap'},ports:[{name:'http-acme',port:80,targetPort:8080}]} },
  { apiVersion:'networking.k8s.io/v1',kind:'NetworkPolicy',metadata:meta('allow-acme-bootstrap'),spec:{podSelector:{matchLabels:{app:'certificate-bootstrap'}},policyTypes:['Ingress'],ingress:[{ports:[{protocol:'TCP',port:8080}]}]} },
];
mkdirSync('.local/azure',{recursive:true});
writeFileSync('.local/azure/acme-bootstrap.yaml',items.map(d=>stringify(d)).join('---\n'));
