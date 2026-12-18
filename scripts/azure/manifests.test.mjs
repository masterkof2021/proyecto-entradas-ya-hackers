import test from 'node:test';
import assert from 'node:assert/strict';
import { manifests, services, databases } from './manifests.mjs';
const images = Object.fromEntries([...services, 'postgres', 'mailpit'].map(n => [n, `example.azurecr.io/${n}@sha256:${'a'.repeat(64)}`]));
const render = options => manifests({ images, publicUrl: 'https://demo.example.test', ...options });
test('referencias, puertos, almacenamiento y credenciales de los ocho componentes', () => {
  const docs = render();
  const find = (kind, name) => docs.find(d => d.kind === kind && d.metadata.name === name);
  for (const name of services) {
    const dep = find('Deployment', name);
    const service = find('Service', name);
    assert.equal(dep.spec.template.metadata.labels.app, service.spec.selector.app);
    assert.equal(dep.spec.template.spec.automountServiceAccountToken, false);
    assert.equal(service.spec.type, name === 'web' ? 'LoadBalancer' : 'ClusterIP');
    const c = dep.spec.template.spec.containers[0];
    assert.ok(c.image.includes('@sha256:'));
    assert.ok(c.ports.some(p => p.containerPort === service.spec.ports[0].targetPort));
    assert.equal(c.securityContext.readOnlyRootFilesystem, true);
    if (databases.includes(name)) {
      const job = find('Job', `migrate-${name}`);
      assert.ok(job);
      assert.notEqual(job.spec.template.metadata.labels.app, service.spec.selector.app, 'Service no debe enviar trafico a Jobs de migracion');
    }
    if (['events', 'tickets'].includes(name)) {
      assert.equal(dep.spec.replicas, 1);
      assert.equal(dep.spec.strategy.type, 'Recreate');
      assert.ok(dep.spec.template.spec.volumes.some(v => v.persistentVolumeClaim));
    }
  }
  assert.equal(find('StatefulSet', 'postgres').spec.volumeClaimTemplates[0].spec.storageClassName, 'managed-csi');
  assert.ok(!docs.some(d => d.kind === 'Secret'));
  assert.ok(!find('Job', 'seed-auth'));
});
test('staging solo lectura, TLS y rechazo de imagenes mutables', () => {
  const docs = render({ readonly: true });
  const config = docs.find(d => d.kind === 'ConfigMap' && d.metadata.name === 'web-nginx').data['default.conf'];
  assert.ok(config.includes('listen 8443 ssl'));
  assert.ok(config.includes('return 405'));
  assert.ok(!render().find(d => d.kind === 'ConfigMap' && d.metadata.name === 'web-nginx').data['default.conf'].includes('return 405'));
  assert.throws(() => render({ images: { ...images, auth: 'auth:latest' } }), /digest/);
  assert.throws(() => render({ publicUrl: 'http://demo.example.test' }), /HTTPS/);
});
