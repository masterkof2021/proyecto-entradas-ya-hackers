import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const base = 'http://localhost:18080';
const names = ['web','auth','events','orders','payments','tickets','notifications','checkin'];
const evidence = { checkedAt: new Date().toISOString(), images: [], checks: [] };
let cleanup = async () => {};
function docker(args) {
  const result = spawnSync('docker', args, { encoding: 'utf8', windowsHide: true });
  if (result.status !== 0) throw new Error('No se pudo verificar Docker: ' + args.slice(0,2).join(' '));
  return result.stdout.trim();
}
async function request(path, { token, body, method = body ? 'POST' : 'GET', status = 200, key } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (key) headers['Idempotency-Key'] = key;
  const result = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  const value = await result.json();
  assert.equal(result.status, status, `${method} ${path}: ${JSON.stringify(value)}`);
  return value;
}
async function main() {
  for (const [index,name] of names.entries()) {
    const tag = `eya-win-${name}:local`;
    const item = JSON.parse(docker(['image','inspect',tag]))[0];
    const instance = JSON.parse(docker(['inspect','eya-win-' + name]))[0];
    assert.equal(instance.State.Health.Status, 'healthy', name);
    assert.equal(instance.Image, item.Id, name + ': imagen vigente');
    assert.equal(instance.Config.Image, tag, name + ': etiqueta vigente');
    assert.equal(item.Config.User, name === 'web' ? 'nginx' : 'node');
    assert.equal(instance.HostConfig.ReadonlyRootfs,true,name+': sistema de archivos de solo lectura');
    assert.ok(instance.HostConfig.CapDrop.includes('ALL'),name+': sin capacidades extra');
    assert.ok(instance.HostConfig.SecurityOpt.includes('no-new-privileges'),name+': sin escalada de privilegios');
    const health = await fetch(`http://localhost:${index === 0 ? 18080 : 13000 + index}/health`);
    assert.equal(health.status, 200, name + ': salud desde Windows');
    evidence.images.push({ service:name, tag, id:item.Id, sizeBytes:item.Size, user:item.Config.User, health:'healthy' });
  }
  evidence.checks.push('Ocho imagenes distintas y contenedores saludables, sin ejecutar la aplicacion como root.');
  assert.equal(new Set(evidence.images.map(x=>x.id)).size, 8);
  const html = await (await fetch(base)).text();
  assert.match(html, /assets\/main.js/);
  assert.equal((await fetch(base + '/assets/main.js')).status, 200);
  assert.equal((await fetch(base + '/internal/tickets/lookup')).status, 404);
  assert.equal((await fetch(base + '/api/payments')).status, 404);
  const login = email => request('/api/auth/login', {body:{email,password:'demo-entradasya'}});
  const organizer = await login('organizador@example.test');
  const gate = await login('portero@example.test');
  const uploaded=await request('/api/events/images',{token:organizer.token,status:201,
    body:{content:readFileSync('web/public/concierto.webp').toString('base64')}});
  const cover=await fetch(base+uploaded.imagePath);
  assert.equal(cover.status,200);
  assert.match(cover.headers.get('content-type'),/image\/webp/);
  const imageBytes=Buffer.from(await cover.arrayBuffer());
  assert.equal(imageBytes.subarray(0,4).toString(),'RIFF');
  assert.equal(imageBytes.subarray(8,12).toString(),'WEBP');
  const email = `docker-${randomUUID()}@example.test`;
  await request('/api/auth/register', {body:{name:'Invalido',email,password:'demo-docker-2026',role:'organizador'},status:400});
  await request('/api/auth/register', {body:{name:'Prueba Docker',email,password:'demo-docker-2026'},status:201});
  const client = await request('/api/auth/login', {body:{email,password:'demo-docker-2026'}});
  const event = await request('/api/events', {token:organizer.token,body:{
    name:'Verificacion Docker',date:new Date(Date.now()+7*86400000).toISOString(),venue:'Laboratorio local',
    imageUrl:base+uploaded.imagePath,description:'Evento para verificar las ocho imagenes; se cancela al finalizar.',
  },status:201});
  const sector = await request(`/api/events/${event.id}/sectors`, {token:organizer.token,body:{name:'General',unitPriceMinor:7500,capacity:2},status:201});
  const setStatus = status => request(`/api/events/${event.id}/status`, {method:'PUT',token:organizer.token,body:{status}});
  cleanup = () => setStatus('cancelled');
  await setStatus('published');
  const selection = {eventId:event.id,sectorId:sector.id,quantity:1,recipientEmail:email};
  for(const quantity of [0,7,1.5]) await request('/api/orders',{token:client.token,key:randomUUID(),body:{...selection,quantity,paymentCode:'1234'},status:400});
  const key = randomUUID();
  const buy = (paymentCode, idempotencyKey = randomUUID(), status = 200) => request('/api/orders', {token:client.token,key:idempotencyKey,body:{...selection,paymentCode},status});
  const order = await buy('1234',key);
  assert.equal(order.status,'paid');
  assert.equal(order.ticketStatus,'ready');
  assert.equal(order.notificationStatus,'sent');
  assert.equal((await buy('1234',key)).id, order.id);
  const tickets = (await request('/api/tickets',{token:client.token})).items;
  const ticket = tickets.find(t=>t.orderId === order.id);
  assert.ok(ticket);
  const response = await fetch(base+ticket.pdfUrl,{headers:{Authorization:'Bearer '+client.token}});
  assert.equal(response.status,200);
  const pdf = Buffer.from(await response.arrayBuffer());
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
  assert.match(pdf.toString('latin1'), /\/Subtype \/Image/);
  mkdirSync('.local/docker',{recursive:true});
  writeFileSync('.local/docker/verification-ticket.pdf',pdf);
  // El test obtiene el codigo de su propia entrada dentro de tickets para
  // ejercitar checkin. No publica el codigo ni las credenciales en la evidencia.
  assert.match(ticket.id,/^[a-f0-9-]{36}$/);
  const code = docker(['exec','eya-win-postgres','psql','-X','-U','entradasya','-d','tickets_db','-At','-c',
    `SELECT code FROM tickets WHERE id='${ticket.id}'`]);
  const scan = () => request('/api/checkins',{token:gate.token,body:{eventId:event.id,code}});
  assert.equal((await scan()).allowed,true);
  assert.equal((await scan()).reason,'ALREADY_USED');
  const declined = await buy('0000',randomUUID(),422);
  assert.equal(declined.code,'PAYMENT_DECLINED');
  assert.equal((await request('/api/orders/'+declined.orderId,{token:client.token})).status,'rejected');
  const refreshed = await request('/api/events/'+event.id);
  assert.equal(refreshed.sectors.find(s=>s.id===sector.id).available,1);
  const messages = await (await fetch('http://localhost:18025/api/v1/messages')).json();
  assert.ok(messages.messages.some(m=>m.To.some(t=>t.Address===email)),'Correo de compra en Mailpit');
  await setStatus('cancelled');
  evidence.checks.push('Nginx y React, registro y roles, compra y pago, idempotencia, PDF con imagen QR, correo en Mailpit, ingreso unico y liberacion de cupos por pago rechazado.');
  writeFileSync('.local/docker/verification.json',JSON.stringify(evidence,null,2)+'\n');
  console.log('Verificacion Docker aprobada: 8 imagenes, 8 servicios saludables y flujo completo por Nginx.');
}
main().catch(async error=>{await cleanup().catch(()=>{});console.error(error);process.exitCode=1;});
