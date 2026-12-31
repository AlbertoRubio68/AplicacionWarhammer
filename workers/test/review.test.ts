import {beforeAll,afterAll,it,expect} from 'vitest';
import {signedExample} from './signed.mjs';
import {localWorker} from './local.mjs';
import {createHash} from 'node:crypto';
let example:ReturnType<typeof signedExample>, env:Awaited<ReturnType<typeof localWorker>>, jwt:string;
beforeAll(async()=>{
  example=signedExample(); env=await localWorker(example.publicDer); jwt=await env.issue();
});
afterAll(async()=>env?.dispose());
async function post(data:unknown,token=jwt){
  const response=await env.API.fetch(new Request('https://local/api/review',{method:'POST',headers:{'Cf-Access-Jwt-Assertion':token,'X-Codex':'1','Content-Type':'application/json'},body:JSON.stringify(data)}));
  expect(response.headers.get('Cache-Control')).toContain('no-store');
  return response;
}
const recipient=createHash('sha256').update(JSON.stringify(['codex-test','owner-test'])).digest('hex');
const slot=`private/inbox/local/${recipient}.json`;
async function inbox(status:number,token=jwt,method='GET'){
  const res=await env.API.fetch(new Request('https://local/api/inbox',{method,headers:{'Cf-Access-Jwt-Assertion':token,'X-Codex':'1'}}));
  expect(res.headers.get('Cache-Control')).toContain('no-store');
  expect(res.status).toBe(status);
  const raw=await res.text();
  if(status!==200) expect(raw).not.toContain('signature');
  return raw;
}
it('bandeja fija privada: solo lectura, sesión, validación completa antes de devolver bytes',async()=>{
  const raw=JSON.stringify(example.file);
  await env.IMAGES.put(slot.replace('/local/','/dev/'),raw);
  await inbox(204);
  await inbox(401,'');await inbox(403,await env.issue({sub:'other'}));
  await inbox(405,jwt,'PUT');await inbox(404,jwt,'POST');
  for(const bad of [raw+' ',raw.replace('Perfila','Cambia'),JSON.stringify({...example.file,signature:'A'.repeat(86)+'=='}),
    ...[example.revise({},1),example.revise({},Date.now(),'other'),example.revise({guide:{}})].map(({payload,manifest:{issued,signature}})=>JSON.stringify({payload,issued,signature}))]){
    await env.IMAGES.put(slot,bad);await inbox(422);
  }
  await env.IMAGES.put(slot,'x'.repeat(5242881));await inbox(413);
  await env.IMAGES.put(slot,raw);
  expect(await inbox(200)).toBe(raw);
  expect(await env.DB.prepare('SELECT count(*) n FROM pintor_reviews').first('n')).toBe(0);
});
it('firma CLI → revisión sin ficha → doble aprobación concurrente → D1/R2 únicos',async()=>{
  const {manifest,payload}=example;
  const preview=await post({action:'preview',manifest});
  expect(preview.status).toBe(200);
  const {ticket}=await preview.json() as {ticket:string};
  const count=()=>env.DB.prepare("SELECT count(*) AS n FROM miniatures WHERE id LIKE 'hermes-%'").first('n');
  expect(await count()).toBe(0);
  const data={action:'approve',manifest,ticket,payload};
  expect((await post({...data,payload:{...payload,name:'cambio'}})).ok).toBe(false);
  expect((await post({...data,ticket:crypto.randomUUID()})).ok).toBe(false);
  expect(await count()).toBe(0);
  const results=await Promise.all([post(data),post(data)]);
  expect(results.map(r=>r.status)).toEqual([200,200]);
  expect((await post({action:'reject',manifest,ticket})).status).toBe(409);
  expect((await post(data)).ok).toBe(true);
  expect(await count()).toBe(1);
  await env.IMAGES.put(slot,JSON.stringify(example.file));await inbox(204);
  expect(await env.DB.prepare('SELECT guide FROM journals WHERE miniature_id=?').bind('hermes-'+manifest.operation).first('guide')).toBe(JSON.stringify(payload.guide));
  for(const frame of payload.frames){
    const obj=await env.IMAGES.get(`private/${frame.id}.webp`);
    expect(obj && btoa(String.fromCharCode(...new Uint8Array(await obj.arrayBuffer())) )===frame.base64).toBe(true);
  }
});

it('deniega emisor, destinatario, caducidad, sesión y campos no autorizados',async()=>{
  const {manifest,revise}=example;
  const action='preview';
  expect((await post({action,manifest},'')).status).toBe(401);
  expect((await post({action,manifest},await env.issue({sub:'other'}))).status).toBe(403);
  expect((await post({action,manifest,owner:'owner-test'})).status).toBe(400);
  for(const bad of [{...manifest,revision:'0'.repeat(64)},revise({},1).manifest,revise({},Date.now(),'foreign').manifest,revise({},Date.now()+60000).manifest]){
    expect((await post({action,manifest:bad})).status).toBe(400);
  }
});

it('corrección invalida el ticket y archivo anteriores; rechazo definitivo sin fotos',async()=>{
  const operation=crypto.randomUUID();
  const old=example.revise({operation},Date.now()-1000);
  const current=example.revise({operation,name:'Nueva'});
  const open=(manifest:unknown)=>post({action:'preview',manifest});
  const prev=await (await open(old.manifest)).json() as {ticket:string};
  const {ticket}=await (await open(current.manifest)).json() as {ticket:string};
  const deposit=({payload,manifest:{issued,signature}}:typeof current)=>env.IMAGES.put(slot,JSON.stringify({payload,issued,signature}));
  await deposit(old);await inbox(204);
  await deposit(current);await inbox(200);
  const before=await env.IMAGES.list();
  expect((await open(old.manifest)).status).toBe(409);
  expect((await post({...old,ticket:prev.ticket,action:'approve'})).status).toBe(409);
  expect((await post({...current,ticket:prev.ticket,action:'approve'})).status).toBe(409);
  for(let i=0;i<2;i++) expect((await post({action:'reject',ticket,manifest:current.manifest})).ok).toBe(true);
  expect((await post({...current,ticket,action:'approve'})).status).toBe(409);
  expect((await open(current.manifest)).status).toBe(409);
  await inbox(204);
  expect((await env.IMAGES.list()).objects.length).toBe(before.objects.length);
  expect(await env.DB.prepare('SELECT id FROM miniatures WHERE id=?').bind('hermes-'+operation).first()).toBeNull();
});
