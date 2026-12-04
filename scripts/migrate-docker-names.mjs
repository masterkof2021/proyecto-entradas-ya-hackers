import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { imageName, containerName, supportImages } from './docker-names.mjs';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const services = ['web','auth','events','orders','payments','tickets','notifications','checkin'];
const all = [...services, ...Object.keys(supportImages)];
const path = '.local/docker/naming-migration.json';
function docker(args, optional = false) {
  const result = spawnSync('docker', args, { encoding:'utf8', windowsHide:true });
  if (result.status !== 0) {
    if (optional) return undefined;
    throw new Error(result.stderr || result.error?.message || 'Docker no disponible');
  }
  return result.stdout.trim();
}
const inspect = name => {
  const value = docker(['inspect','--type','container',name], true);
  return value ? JSON.parse(value)[0] : undefined;
};
const imageId = name => docker(['image','inspect',name,'--format','{{.Id}}'],true);
const mounts = item => item.Mounts.map(({Type,Name,Source,Destination,RW})=>({Type,Name,Source,Destination,RW})).sort((a,b)=>a.Destination.localeCompare(b.Destination));

if (process.argv[2] === '--verify' || process.argv[2] === '--cleanup') {
  const saved = JSON.parse(readFileSync(path,'utf8'));
  for (const entry of saved.images) assert.equal(imageId(entry.to),entry.id,entry.to);
  for (const entry of saved.containers) {
    const current = inspect(entry.to);
    assert.ok(current,entry.to);
    assert.deepEqual(mounts(current),entry.mounts,entry.to+': volumenes conservados');
    assert.equal(current.Config.Image,imageName(entry.service));
    assert.equal(current.Image,saved.images.find(x=>x.to===imageName(entry.service)).id);
    assert.equal(current.State.Running,true);
  }
  if (process.argv[2] === '--cleanup') {
    for (const entry of saved.images.filter(x=>x.from.startsWith('entradasya-hackers/'))) {
      const oldId = imageId(entry.from);
      if (!oldId) continue;
      assert.equal(oldId,entry.id,'La etiqueta anterior cambio; se conserva.');
      docker(['image','rm',entry.from]); // Solo retirar etiquetas; nunca borrar volumenes ni forzar.
    }
  }
  console.log('Verificado: mismos identificadores de imagen, mismos volumenes y nuevos nombres.');
} else {
  assert.ok(!existsSync(path),'Ya existe el registro de migracion. Usa --verify o --cleanup; se conserva la evidencia original.');
  const images = docker(['image','ls','--filter','reference=entradasya-hackers/*','--format','json']).split('\n').filter(Boolean).map(line=>JSON.parse(line))
    .map(item=>({from:`${item.Repository}:${item.Tag}`,to:imageName(item.Repository.split('/')[1],item.Tag==='v1'?'local':item.Tag)}));
  for (const [name,source] of Object.entries(supportImages)) images.push({from:source,to:imageName(name)});
  const containers = [];
  // Comprobar todos los conflictos antes de cambiar etiquetas o contenedores.
  for (const entry of images) {
    entry.id = imageId(entry.from);
    assert.ok(entry.id,'Falta '+entry.from);
    const target = imageId(entry.to);
    assert.ok(!target || target===entry.id,'Etiqueta ocupada: '+entry.to);
  }
  for (const name of all) {
    assert.ok(images.some(x=>x.to===imageName(name)),'Falta imagen activa: '+name);
    const from = 'entradasya-hackers-'+name, to = containerName(name);
    const old = inspect(from), target = inspect(to);
    assert.ok(!old || !target,'Existen ambos contenedores: '+name);
    const current = old ?? target;
    if (!current) continue;
    assert.equal(current.Config.Labels?.['com.entradasya.project'],'hackers','Contenedor ajeno: '+name);
    containers.push({service:name,from:old?from:to,to,mounts:mounts(current)});
  }
  mkdirSync('.local/docker',{recursive:true});
  writeFileSync(path,JSON.stringify({date:new Date().toISOString(),images,containers},null,2)+'\n');
  for (const entry of images) docker(['tag',entry.from,entry.to]);
  for (const entry of containers) if (entry.from!==entry.to) docker(['rename',entry.from,entry.to]);
  console.log('Etiquetas y contenedores renombrados. Ejecutar docker-local.mjs start y verificar antes de --cleanup.');
}
