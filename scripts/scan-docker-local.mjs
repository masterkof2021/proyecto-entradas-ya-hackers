import {spawnSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
const dir=resolve('.local/docker/security');
mkdirSync(dir,{recursive:true});
const scanner='aquasec/trivy:0.77.0';
function docker(args){
  const result=spawnSync('docker',args,{stdio:'inherit',windowsHide:true});
  if(result.status!==0) throw new Error('Fallo del analisis local: '+args.slice(0,2).join(' '));
}
if(process.argv.includes('--update-db')){
  // No montar el proyecto ni sus imagenes durante la descarga publica.
  docker(['run','--rm','--mount','type=volume,source=entradasya-trivy-cache,target=/root/.cache/trivy',scanner,
    'image','--download-db-only','--skip-version-check','--no-progress']);
}
const summary=[];
function layerSizes(path){
  const data=readFileSync(path),entries=new Map();
  for(let offset=0;offset+512<=data.length;){
    const name=data.subarray(offset,offset+100).toString().replace(/\0.*$/s,'');
    if(!name) break;
    const size=parseInt(data.subarray(offset+124,offset+136).toString().replace(/\0.*$/s,'').trim()||'0',8);
    entries.set(name,data.subarray(offset+512,offset+512+size));
    offset+=512+Math.ceil(size/512)*512;
  }
  const manifest=JSON.parse(entries.get('manifest.json').toString())[0];
  const layers=manifest.Layers.map(name=>entries.get(name));
  return {compressedLayerBytes:layers.reduce((sum,b)=>sum+b.length,0),uncompressedLayerBytes:layers.reduce((sum,b)=>sum+(b[0]===31&&b[1]===139?gunzipSync(b).length:b.length),0)};
}
for(const name of ['web','auth','events','orders','payments','tickets','notifications','checkin']){
  docker(['save','-o',resolve(dir,'image.tar'),`eya-win-${name}:local`]);
  const sizes=layerSizes(resolve(dir,'image.tar'));
  // Sin red y sin socket Docker: el escaner solo lee el archivo local y la DB.
  docker(['run','--rm','--network','none',
    '--mount','type=volume,source=entradasya-trivy-cache,target=/root/.cache/trivy',
    '--mount',`type=bind,source=${dir},target=/work`,scanner,
    'image','--input','/work/image.tar','--offline-scan','--skip-db-update','--skip-java-db-update',
    '--skip-version-check','--scanners','vuln','--no-progress','--format','json','--output',`/work/${name}.json`]);
  const report=JSON.parse(readFileSync(resolve(dir,name+'.json'),'utf8'));
  const counts={CRITICAL:0,HIGH:0,MEDIUM:0,LOW:0,UNKNOWN:0};
  for(const result of report.Results??[]) for(const item of result.Vulnerabilities??[]) counts[item.Severity]++;
  summary.push({service:name,...sizes,...counts,targets:(report.Results??[]).map(item=>item.Target)});
  console.log(name+': '+JSON.stringify(counts));
}
writeFileSync(resolve(dir,'summary.json'),JSON.stringify({date:new Date().toISOString(),scanner,network:'none',summary},null,2)+'\n');
// El informe se conserva; cualquier CVE bloquea el comando y el pipeline que lo invoque.
if(summary.some(item=>['CRITICAL','HIGH','MEDIUM','LOW','UNKNOWN'].some(level=>item[level]>0))){
  console.error('BLOQUEADO: se encontraron vulnerabilidades en las imagenes. Revisar summary.json.');
  process.exitCode=1;
}
