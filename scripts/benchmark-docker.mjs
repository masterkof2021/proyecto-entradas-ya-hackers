import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';

const variant = process.argv[2] ?? 'optimized';
if (!['baseline', 'optimized'].includes(variant)) throw new Error('Usa baseline u optimized.');
const names = ['web','auth','events','orders','payments','tickets','notifications','checkin'];
const exec = args => {
  const r=spawnSync('docker',args,{encoding:'utf8',windowsHide:true});
  if(r.status!==0) throw new Error(r.stderr);
  return r.stdout.trim();
};
const start = name => new Promise((accept,reject)=>{
  const p=spawn('docker',['start',name],{stdio:'ignore',windowsHide:true});
  p.on('error',reject); p.on('exit',code=>code===0?accept():reject(new Error('docker start fallo')));
});
const result={variant,date:new Date().toISOString(),samplesPerService:3,method:'Tiempo desde invocar docker start hasta el primer /health HTTP 200; dependencias disponibles, imagen ya local. Incluye Docker CLI, motor, proceso, migracion local y consulta real de salud.',services:[]};
for(const [index,name] of names.entries()){
  const container='entradasya-hackers-'+name;
  const image=JSON.parse(exec(['image','inspect','entradasya-hackers/'+name+':v1']))[0];
  const url=`http://localhost:${index===0?18080:13000+index}/health`;
  const samples=[];
  for(let i=0;i<3;i++){
    exec(['stop',container]);
    const before=performance.now();
    const started=start(container);
    let ready=false;
    while(performance.now()-before<30000){
      try { if((await fetch(url,{signal:AbortSignal.timeout(250)})).status===200){ready=true;break;} } catch{}
      await delay(10);
    }
    await started;
    if(!ready) throw new Error(name+' no alcanzo salud.');
    samples.push(Math.round(performance.now()-before));
  }
  const latencies=[];
  for(let i=0;i<20;i++){
    const before=performance.now();
    const response=await fetch(url); await response.text();
    if(!response.ok) throw new Error('Fallo de salud: '+name);
    latencies.push(performance.now()-before);
  }
  const median=items=>[...items].sort((a,b)=>a-b)[Math.floor(items.length/2)];
  const logs=exec(['logs',container,'--tail','30']).split('\n').filter(line=>line.startsWith('{')).flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}});
  const processStartupMs=logs.filter(line=>typeof line.startupMs==='number').at(-1)?.startupMs;
  result.services.push({name,imageId:image.Id,imageBytes:image.Size,startupSamplesMs:samples,startupMedianMs:median(samples),healthMedianMs:Math.round(median(latencies)*100)/100,processStartupMs});
  console.log(`${name}: ${Math.round(image.Size/1e6)} MB; arranque HTTP ${median(samples)} ms; salud ${median(latencies).toFixed(2)} ms`);
}
mkdirSync('.local/docker',{recursive:true});
writeFileSync(`.local/docker/benchmark-${variant}.json`,JSON.stringify(result,null,2)+'\n');
