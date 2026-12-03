import { build } from 'esbuild';
import { Ajv } from 'ajv';
import addFormats from 'ajv-formats';
import standaloneCode from 'ajv/dist/standalone/index.js';
import YAML from 'yaml';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const name=process.argv[2];
if(!['auth','events','orders','payments','tickets','notifications','checkin'].includes(name)) throw new Error('Servicio invalido.');
const output=resolve('.build/output');
const generated=resolve('.build/generated');
await mkdir(join(output,'scripts'),{recursive:true});
await mkdir(generated,{recursive:true});
const contract=YAML.parse(await readFile('docs/openapi.yaml','utf8'));
const schemaId='https://entradasya.example.test/openapi';
const ajv=new Ajv({strict:false,code:{source:true,optimize:2}});
addFormats(ajv);
ajv.addSchema(contract,schemaId);
const resolveRef=value=>{
  if(!value?.$ref) return value;
  return value.$ref.slice(2).split('/').reduce((value,key)=>value[key],contract);
};
const absoluteRefs=value=>{
  if(Array.isArray(value)) return value.map(absoluteRefs);
  if(value&&typeof value==='object') return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,key==='$ref'&&v.startsWith('#')?schemaId+v:absoluteRefs(v)]));
  return value;
};
const exportsMap={};
const schemas=new Map();
function compile(schema){
  if(!schema) return 'null';
  const key=JSON.stringify(schema);
  if(schemas.has(key)) return schemas.get(key);
  const id='v'+schemas.size;
  const schemaUrl=schemaId+'/compiled/'+id;
  ajv.addSchema({...absoluteRefs(schema),$id:schemaUrl},schemaUrl);
  exportsMap[id]=schemaUrl;
  schemas.set(key,`validators.${id}`);
  return `validators.${id}`;
}
const entries=[];
for(const [path,methods] of Object.entries(contract.paths)){
  for(const [method,spec] of Object.entries(methods)){
    const params=(spec.parameters??[]).map(resolveRef).map(p=>`{...${JSON.stringify(p)},validate:${compile(p.schema)}}`);
    const responses=Object.entries(spec.responses).map(([status,r])=>`${JSON.stringify(status)}:${compile(resolveRef(r).content?.['application/json']?.schema)}`);
    entries.push(`[${JSON.stringify(spec.operationId)},{path:${JSON.stringify(path)},method:${JSON.stringify(method)},security:${JSON.stringify((spec.security??contract.security)[0])??'undefined'},parameters:[${params.join(',')}],responses:{${responses.join(',')}},body:${compile(spec.requestBody?.content['application/json']?.schema)}}]`);
  }
}
await writeFile(join(generated,'validators.cjs'),standaloneCode(ajv,exportsMap));
const compiled=createRequire(import.meta.url)(join(generated,'validators.cjs'));
const samples=[undefined,null,false,true,0,1,1.5,-1,7,'','incorrecto','2026-12-03T12:00:00Z','1b4e28ba-2fa1-4df1-b402-0bbb8c31655a',[],{},
  {name:'Cliente',email:'cliente@example.test',password:'demo-docker-2026'},
  {name:'Cliente',email:'invalido',password:''},{status:'published'},{status:'inventado'},
  {quantity:0},{quantity:1},{quantity:7},{quantity:1.5},{allowed:false,reason:'ALREADY_USED'},
  {eventId:'1b4e28ba-2fa1-4df1-b402-0bbb8c31655a',sectorId:'1b4e28ba-2fa1-4df1-b402-0bbb8c31655a',quantity:1,recipientEmail:'cliente@example.test',paymentCode:'1234'}];
for(const [id,url] of Object.entries(exportsMap)) for(const value of samples){
  assert.equal(compiled[id](value),ajv.getSchema(url)(value),`Validador precompilado diferente: ${id}`);
}
await writeFile(join(generated,'validation.mjs'),`import * as validators from './validators.cjs';\nexport const contract=${JSON.stringify(contract)};\nexport const operations=new Map([${entries.join(',')}]);\n`);
const migrations=await Promise.all((await readdir(`services/${name}`)).filter(f=>/^\d{3}-[a-z0-9-]+\.sql$/.test(f)).sort().map(async file=>({version:file.slice(0,-4),sql:await readFile(`services/${name}/${file}`,'utf8')})));
const plugin={name:'production-artifacts',setup(builder){
  builder.onResolve({filter:/^#service$/},()=>({path:resolve(`services/${name}/index.ts`)}));
  builder.onResolve({filter:/^#seed$/},()=>name==='auth'?{path:resolve('services/auth/index.ts')}:{path:'empty-seed',namespace:'generated'});
  builder.onResolve({filter:/^#runtime-config$/},()=>({path:'config',namespace:'generated'}));
  builder.onLoad({filter:/.*/,namespace:'generated'},args=>({loader:'js',contents:args.path==='config'?`export const serviceName=${JSON.stringify(name)};export const migrations=${JSON.stringify(migrations)};`:'export const seed=async()=>{};'}));
  builder.onLoad({filter:/[\\/]shared[\\/]api\.ts$/},async args=>{
    const source=await readFile(args.path,'utf8');
    const begin=source.indexOf('export const contract:');
    const end=source.indexOf('export class ApiError');
    if(begin<0||end<0) throw new Error('Cambio la estructura del modulo API; revisar la generacion.');
    const header=source.slice(0,begin).replace(/^import .* from '(?:node:fs|ajv|ajv-formats|yaml)';\r?\n/gm,'');
    return {loader:'ts',resolveDir:dirname(args.path),contents:header+`import {contract,operations} from ${JSON.stringify(join(generated,'validation.mjs'))};export {contract};\n`+source.slice(end)};
  });
}};
const banner=`import {createRequire as _createRequire} from 'node:module';import {fileURLToPath as _fileURLToPath} from 'node:url';import {dirname as _dirname} from 'node:path';const require=_createRequire(import.meta.url);const __filename=_fileURLToPath(import.meta.url);const __dirname=_dirname(__filename);`;
const options={bundle:true,platform:'node',target:'node24',format:'esm',minify:true,legalComments:'external',define:{'process.env.NODE_ENV':'"production"'},external:['sharp','pg-native'],banner:{js:banner},plugins:[plugin],metafile:true};
const result=await build({...options,entryPoints:['docker/runtime-entry.mjs'],outfile:join(output,'scripts/service.mjs')});
const traced=new Set(Object.keys(result.metafile.inputs).map(p=>p.match(/(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean));
await cp('docker/healthcheck.mjs',join(output,'healthcheck.mjs'));
if(name==='events'){
  const copied=new Set();
  async function copyPackage(pkg,optional=false){
    if(copied.has(pkg)) return;
    const source=resolve('node_modules',pkg);
    let manifest;
    try{manifest=JSON.parse(await readFile(join(source,'package.json'),'utf8'));}
    catch(error){if(optional&&error.code==='ENOENT') return;throw error;}
    copied.add(pkg);
    traced.add(pkg);
    await mkdir(dirname(join(output,'node_modules',pkg)),{recursive:true});
    await cp(source,join(output,'node_modules',pkg),{recursive:true});
    for(const dep of Object.keys(manifest.dependencies??{})) await copyPackage(dep);
    for(const dep of Object.keys(manifest.optionalDependencies??{})) await copyPackage(dep,true);
  }
  await copyPackage('sharp');
  await mkdir(join(output,'docker'),{recursive:true});
  await build({...options,entryPoints:['docker/seed-events.mjs'],outfile:join(output,'docker/seed-events.mjs')});
}
if(name==='tickets') await cp('node_modules/pdfkit/js/data',join(output,'scripts/data'),{recursive:true});
// El bundle conserva el inventario de bibliotecas para escanear vulnerabilidades.
const lock=JSON.parse(await readFile('package-lock.json','utf8'));
const dependencies=Object.fromEntries([...traced].sort().map(pkg=>[pkg,lock.packages['node_modules/'+pkg]?.version]).filter(([,version])=>version));
const manifest={name:'entradasya-runtime-'+name,version:'1.0.0',private:true,type:'module',dependencies};
const packages={'':manifest};
for(const pkg of Object.keys(dependencies)) packages['node_modules/'+pkg]=lock.packages['node_modules/'+pkg];
await writeFile(join(output,'package.json'),JSON.stringify(manifest,null,2)+'\n');
await writeFile(join(output,'package-lock.json'),JSON.stringify({name:manifest.name,version:manifest.version,lockfileVersion:3,requires:true,packages},null,2)+'\n');
await writeFile(join(output,'build-info.json'),JSON.stringify({service:name,nodeBuild:process.version,validators:schemas.size,sourceInputs:Object.keys(result.metafile.inputs).length},null,2)+'\n');
console.log(`Artefacto ${name}: bundle minificado, ${schemas.size} validadores precompilados y solo dependencias necesarias.`);
