import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { stringify } from 'yaml';

export const services = ['web', 'auth', 'events', 'orders', 'payments', 'tickets', 'notifications', 'checkin'];
export const databases = services.filter(n => !['web', 'notifications'].includes(n));
export const namespace = 'entradasya';
const port = n => n === 'web' ? 8080 : 3000 + services.indexOf(n);
const labels = n => ({ app: n, 'app.kubernetes.io/part-of': 'entradasya' });
const resource = (kind, name, spec, apiVersion = 'v1') => ({ apiVersion, kind, metadata: { name, namespace, labels: labels(name) }, ...spec });
const val = (name, value) => ({ name, value: String(value) });
const secret = (name, key = name) => ({ name, valueFrom: { secretKeyRef: { name: 'entradasya-runtime', key } } });
const resources = (memory = '256Mi', cpu = '500m') => ({ requests: { cpu: '50m', memory: '64Mi' }, limits: { cpu, memory } });
const hardened = uid => ({ runAsNonRoot: true, runAsUser: uid, runAsGroup: uid, allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: ['ALL'] } });
const podSecurity = gid => ({ runAsNonRoot: true, fsGroup: gid, fsGroupChangePolicy: 'OnRootMismatch', seccompProfile: { type: 'RuntimeDefault' } });
const pvc = (name, size) => resource('PersistentVolumeClaim', name, { spec: { accessModes: ['ReadWriteOnce'], storageClassName: 'managed-csi', resources: { requests: { storage: size } } } });
const svc = (name, ports, type = 'ClusterIP') => resource('Service', name, { spec: { type, selector: { app: name }, ports } });
const tcpProbe = p => ({ tcpSocket: { port: p }, periodSeconds: 10, timeoutSeconds: 3, failureThreshold: 3 });

export function manifests({ images, publicUrl, readonly = false, seedDemo = false, azureDnsLabel }) {
  const url = new URL(publicUrl);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('PUBLIC_URL debe ser el origen HTTPS sin ruta.');
  if (azureDnsLabel && !/^[a-z][a-z0-9-]{2,50}$/.test(azureDnsLabel)) throw new Error('AZURE_DNS_LABEL invalido');
  for (const name of [...services, 'postgres', 'mailpit']) {
    if (!/^[a-z0-9][a-z0-9./_-]*@sha256:[a-f0-9]{64}$/.test(images[name] ?? '')) throw new Error(`Falta imagen por digest: ${name}`);
  }
  const docs = [
    { apiVersion: 'v1', kind: 'Namespace', metadata: { name: namespace, labels: { 'pod-security.kubernetes.io/enforce': 'restricted', 'pod-security.kubernetes.io/audit': 'restricted', 'pod-security.kubernetes.io/warn': 'restricted' } } },
    resource('ServiceAccount', 'runtime', { automountServiceAccountToken: false }),
    pvc('events-images', '2Gi'), pvc('tickets-pdf', '2Gi'),
  ];
  let nginx = readFileSync(new URL('../../web/nginx.docker.conf', import.meta.url), 'utf8');
  nginx = nginx.replace('listen 8080;', 'listen 8080;\n    listen 8443 ssl;\n    ssl_certificate /etc/tls/tls.crt;\n    ssl_certificate_key /etc/tls/tls.key;\n    ssl_protocols TLSv1.2 TLSv1.3;');
  // Staging DAST conserva solo consultas. Para la demostracion funcional se desactiva.
  if (readonly) nginx = nginx.replace('server {', 'server {\n    if ($request_method !~ ^(GET|HEAD|OPTIONS)$) { return 405; }');
  docs.push(resource('ConfigMap', 'web-nginx', { data: { 'default.conf': nginx } }));
  const init = '#!/bin/bash\nset -euo pipefail\n' + databases.map(n => `psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres --set=pw="$${n.toUpperCase()}_DB_PASSWORD" <<'SQL'\nCREATE ROLE ${n}_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'pw';\nCREATE DATABASE ${n}_db OWNER ${n}_app;\nREVOKE CONNECT ON DATABASE ${n}_db FROM PUBLIC;\nSQL\n`).join('');
  docs.push(resource('ConfigMap', 'postgres-init', { data: { '10-databases.sh': init } }));
  const pg = {
    name: 'postgres', image: images.postgres, securityContext: hardened(70),
    env: [val('POSTGRES_USER', 'entradasya'), val('POSTGRES_DB', 'postgres'), val('PGDATA', '/var/lib/postgresql/data/pgdata'), secret('POSTGRES_PASSWORD'), ...databases.map(n => secret(`${n.toUpperCase()}_DB_PASSWORD`))],
    ports: [{ containerPort: 5432 }], resources: resources('768Mi', '1000m'),
    startupProbe: { exec: { command: ['pg_isready', '-h', '127.0.0.1', '-U', 'entradasya', '-d', 'postgres'] }, periodSeconds: 5, failureThreshold: 60 },
    readinessProbe: { exec: { command: ['pg_isready', '-h', '127.0.0.1', '-U', 'entradasya', '-d', 'postgres'] }, periodSeconds: 5 },
    livenessProbe: tcpProbe(5432),
    volumeMounts: [{ name: 'data', mountPath: '/var/lib/postgresql/data' }, { name: 'init', mountPath: '/docker-entrypoint-initdb.d', readOnly: true }, { name: 'tmp', mountPath: '/tmp' }, { name: 'run', mountPath: '/var/run/postgresql' }],
  };
  docs.push(svc('postgres', [{ port: 5432, targetPort: 5432 }]));
  docs.push(resource('StatefulSet', 'postgres', { spec: {
    serviceName: 'postgres', replicas: 1, selector: { matchLabels: { app: 'postgres' } },
    template: { metadata: { labels: labels('postgres') }, spec: { serviceAccountName: 'runtime', automountServiceAccountToken: false, securityContext: podSecurity(70), containers: [pg], volumes: [{ name: 'init', configMap: { name: 'postgres-init', defaultMode: 365 } }, { name: 'tmp', emptyDir: { sizeLimit: '64Mi' } }, { name: 'run', emptyDir: {} }] } },
    volumeClaimTemplates: [{ metadata: { name: 'data' }, spec: { accessModes: ['ReadWriteOnce'], storageClassName: 'managed-csi', resources: { requests: { storage: '8Gi' } } } }],
  } }, 'apps/v1'));
  docs.push(svc('mailpit', [{ name: 'smtp', port: 1025, targetPort: 1025 }, { name: 'ui', port: 8025, targetPort: 8025 }]));
  docs.push(resource('Deployment', 'mailpit', { spec: { replicas: 1, selector: { matchLabels: { app: 'mailpit' } }, template: { metadata: { labels: labels('mailpit') }, spec: {
    serviceAccountName: 'runtime', automountServiceAccountToken: false, securityContext: podSecurity(1000),
    containers: [{ name: 'mailpit', image: images.mailpit, securityContext: hardened(1000), resources: resources('128Mi'), env: [val('MP_DATABASE', '/data/mailpit.db'), val('MP_DISABLE_VERSION_CHECK', 'true')], ports: [{ containerPort: 1025 }, { containerPort: 8025 }], startupProbe: { ...tcpProbe(1025), failureThreshold: 30 }, readinessProbe: tcpProbe(1025), livenessProbe: tcpProbe(8025), volumeMounts: [{ name: 'data', mountPath: '/data' }, { name: 'tmp', mountPath: '/tmp' }] }], volumes: [{ name: 'data', emptyDir: { sizeLimit: '128Mi' } }, { name: 'tmp', emptyDir: { sizeLimit: '32Mi' } }],
  } } } }, 'apps/v1'));
  for (const name of services) {
    const env = name === 'web' ? [] : [val('HOST', '0.0.0.0'), val('PORT', port(name)), val('LOG_LEVEL', 'info')];
    if (databases.includes(name)) env.push(secret('DATABASE_URL', `${name.toUpperCase()}_DATABASE_URL`));
    if (['auth', 'events', 'orders', 'tickets', 'checkin'].includes(name)) env.push(secret('JWT_SECRET'));
    if (['events', 'payments', 'tickets', 'notifications'].includes(name)) env.push(secret(`${name.toUpperCase()}_ORDERS_TOKEN`));
    if (['tickets', 'checkin'].includes(name)) env.push(secret('TICKETS_CHECKIN_TOKEN'));
    if (name === 'orders') for (const target of ['events', 'payments', 'tickets', 'notifications']) env.push(val(`${target.toUpperCase()}_URL`, `http://${target}:${port(target)}`), secret(`${target.toUpperCase()}_ORDERS_TOKEN`));
    if (['orders', 'checkin'].includes(name)) env.push(val('HTTP_TIMEOUT_MS', 3000));
    if (name === 'checkin') env.push(val('TICKETS_URL', 'http://tickets:3005'));
    if (name === 'events') env.push(val('EVENTS_IMAGES_DIR', '/data/images'));
    if (name === 'tickets') env.push(val('TICKETS_PDF_DIR', '/data/pdf'));
    if (name === 'notifications') env.push(val('SMTP_HOST', 'mailpit'), val('SMTP_PORT', 1025), val('SMTP_FROM', 'entradasya@example.test'), val('SMTP_TIMEOUT_MS', 2000), val('WEB_BASE_URL', url.origin));
    const persistent = ['events', 'tickets'].includes(name);
    const uid = name === 'web' ? 101 : 1000;
    const container = {
      name, image: images[name], securityContext: hardened(uid), env,
      resources: resources(name === 'web' ? '128Mi' : name === 'events' ? '512Mi' : '256Mi'), ports: [{ containerPort: port(name) }, ...(name === 'web' ? [{ containerPort: 8443 }] : [])],
      startupProbe: { httpGet: { path: '/health', port: port(name) }, periodSeconds: 5, failureThreshold: 60, timeoutSeconds: 3 },
      readinessProbe: { httpGet: { path: '/health', port: port(name) }, periodSeconds: 5, timeoutSeconds: 3 },
      // /health incluye dependencias; liveness TCP evita bucles de reinicio por una caida de DB/SMTP.
      livenessProbe: tcpProbe(port(name)),
      volumeMounts: [{ name: 'tmp', mountPath: '/tmp' }],
    };
    const volumes = [{ name: 'tmp', emptyDir: { sizeLimit: '64Mi' } }];
    if (persistent) {
      const claim = name === 'events' ? 'events-images' : 'tickets-pdf';
      container.volumeMounts.push({ name: 'data', mountPath: name === 'events' ? '/data/images' : '/data/pdf' });
      volumes.push({ name: 'data', persistentVolumeClaim: { claimName: claim } });
    }
    if (name === 'web') {
      container.volumeMounts.push({ name: 'nginx', mountPath: '/etc/nginx/default.conf', subPath: 'default.conf', readOnly: true }, { name: 'tls', mountPath: '/etc/tls', readOnly: true });
      volumes.push({ name: 'nginx', configMap: { name: 'web-nginx' } }, { name: 'tls', secret: { secretName: 'web-tls', defaultMode: 288 } });
    }
    docs.push(resource('Deployment', name, { spec: { replicas: persistent ? 1 : name === 'web' ? 2 : 1, strategy: persistent ? { type: 'Recreate' } : { type: 'RollingUpdate', rollingUpdate: { maxUnavailable: 0, maxSurge: 1 } }, selector: { matchLabels: { app: name } }, template: { metadata: { labels: labels(name) }, spec: { serviceAccountName: 'runtime', automountServiceAccountToken: false, securityContext: podSecurity(uid), terminationGracePeriodSeconds: 30, containers: [container], volumes } } } }, 'apps/v1'));
    docs.push(svc(name, name === 'web' ? [{ name: 'https', port: 443, targetPort: 8443 }] : [{ port: port(name), targetPort: port(name) }], name === 'web' ? 'LoadBalancer' : 'ClusterIP'));
    if (databases.includes(name)) docs.push(resource('Job', `migrate-${name}`, { spec: { backoffLimit: 4, activeDeadlineSeconds: 600, ttlSecondsAfterFinished: 86400, template: { metadata: { labels: labels(`migrate-${name}`) }, spec: { restartPolicy: 'Never', serviceAccountName: 'runtime', automountServiceAccountToken: false, securityContext: podSecurity(1000), containers: [{ name: 'migrate', image: images[name], args: ['migrate'], env, securityContext: hardened(1000), resources: resources(), volumeMounts: [{ name: 'tmp', mountPath: '/tmp' }] }], volumes: [{ name: 'tmp', emptyDir: {} }] } } } }, 'batch/v1'));
    if (name === 'auth' && seedDemo) docs.push(resource('Job', 'seed-auth', { spec: { backoffLimit: 1, activeDeadlineSeconds: 120, template: { metadata: { labels: labels('seed-auth') }, spec: { restartPolicy: 'Never', serviceAccountName: 'runtime', automountServiceAccountToken: false, securityContext: podSecurity(1000), containers: [{ name: 'seed', image: images.auth, args: ['seed'], env, securityContext: hardened(1000), resources: resources() }] } } } }, 'batch/v1'));
  }
  docs.push(resource('NetworkPolicy', 'default-deny', { spec: { podSelector: {}, policyTypes: ['Ingress', 'Egress'] } }, 'networking.k8s.io/v1'));
  docs.push(resource('NetworkPolicy', 'dns', { spec: { podSelector: {}, policyTypes: ['Egress'], egress: [{ to: [{ namespaceSelector: { matchLabels: { 'kubernetes.io/metadata.name': 'kube-system' } } }], ports: [{ protocol: 'UDP', port: 53 }, { protocol: 'TCP', port: 53 }] }] } }, 'networking.k8s.io/v1'));
  const callers = { web: [], auth: ['web'], events: ['web', 'orders'], orders: ['web'], payments: ['orders'], tickets: ['web', 'orders', 'checkin'], notifications: ['orders'], checkin: ['web'], postgres: [...databases, ...databases.map(n => `migrate-${n}`), 'seed-auth'], mailpit: ['notifications'] };
  for (const [target, sources] of Object.entries(callers)) {
    const p = target === 'postgres' ? 5432 : target === 'mailpit' ? 1025 : target === 'web' ? 8443 : port(target);
    const from = target === 'web' ? undefined : sources.map(app => ({ podSelector: { matchLabels: { app } } }));
    docs.push(resource('NetworkPolicy', `allow-${target}`, { spec: { podSelector: { matchLabels: { app: target } }, policyTypes: ['Ingress'], ingress: [{ ...(from ? { from } : {}), ports: [{ protocol: 'TCP', port: p }] }] } }, 'networking.k8s.io/v1'));
  }
  docs.push(resource('NetworkPolicy', 'internal-egress', { spec: { podSelector: {}, policyTypes: ['Egress'], egress: [{ to: [{ podSelector: {} }] }] } }, 'networking.k8s.io/v1'));
  // UID arbitrario alto: los binarios son legibles y fsGroup da acceso a los discos.
  for (const d of docs) {
    if (d.kind === 'Service' && d.metadata.name === 'web' && azureDnsLabel) d.metadata.annotations = { 'service.beta.kubernetes.io/azure-dns-label-name': azureDnsLabel };
    const pod = d.spec?.template?.spec;
    if (!pod) continue;
    const uid = d.metadata.name === 'postgres' ? 70 : d.metadata.name === 'web' ? 10101 : 10000;
    if (d.metadata.name !== 'postgres') {
      pod.securityContext.fsGroup = uid;
      for (const c of pod.containers) Object.assign(c.securityContext, { runAsUser: uid, runAsGroup: uid });
    }
    for (const c of pod.containers) c.imagePullPolicy = 'Always';
    const annotations = {};
    if (pod.containers.some(c => c.env?.some(e => e.valueFrom?.secretKeyRef))) {
      annotations['checkov.io/skip1'] = 'CKV_K8S_35=Aplicacion existente consume entorno; secretKeyRef por clave, sin valores en manifiestos ni logs. Migrar a archivos requiere adaptar la aplicacion.';
    }
    if (d.metadata.name === 'postgres') annotations['checkov.io/skip2'] = 'CKV_K8S_40=UID 70 de postgres:16-alpine3.24; no root, sin privilegios y disco con fsGroup 70. Conservar usuario soportado por la imagen.';
    if (Object.keys(annotations).length) d.metadata.annotations = annotations;
  }
  return docs;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const images = JSON.parse(readFileSync(process.env.IMAGES_FILE ?? '.local/azure/images.json', 'utf8'));
  const docs = manifests({ images, publicUrl: process.env.PUBLIC_URL, readonly: process.env.READONLY_STAGING === 'true', seedDemo: process.env.SEED_DEMO_AUTH === 'true', azureDnsLabel: process.env.AZURE_DNS_LABEL });
  const out = resolve('.local/azure/rendered'); mkdirSync(out, { recursive: true });
  mkdirSync(resolve(out, 'resources'), { recursive: true });
  rmSync(resolve(out, 'resources', 'Job-seed-auth.yaml'), { force: true });
  for (const d of docs) writeFileSync(resolve(out, 'resources', `${d.kind}-${d.metadata.name}.yaml`), stringify(d));
  for (const [file, items] of Object.entries({ namespace: docs.filter(d => d.kind === 'Namespace'), foundation: docs.filter(d => !['Namespace', 'Deployment', 'Job'].includes(d.kind)), migrations: docs.filter(d => d.kind === 'Job' && d.metadata.name.startsWith('migrate-')), seed: docs.filter(d => d.kind === 'Job' && d.metadata.name === 'seed-auth'), application: docs.filter(d => d.kind === 'Deployment') })) {
    writeFileSync(resolve(out, `${file}.json`), JSON.stringify({ apiVersion: 'v1', kind: 'List', items }, null, 2));
  }
  console.log('Manifiestos sin secretos generados en .local/azure/rendered');
}
