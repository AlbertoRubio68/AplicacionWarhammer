// Verificación local adicional: ejecutar desde workers con el entorno del conector.
import {Miniflare} from 'miniflare';
import {build} from 'esbuild';
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {issuer} from './fixture.mjs';
import {signedExample} from './signed.mjs';

const example=signedExample();
const auth=issuer();
const {outputFiles}=await build({entryPoints:['api/src/index.ts'],bundle:true,format:'esm',write:false});
assert.doesNotMatch(outputFiles[0].text,/owner-test|codex-test|intake-test|BEGIN PRIVATE KEY|generateKeyPairSync|fixture\/owner|playwright/);
const {convertV4MiniflareOptions}=await import('miniflare');
const mf=new Miniflare(convertV4MiniflareOptions({cf:false,modules:true,script:outputFiles[0].text,compatibilityDate:'2026-11-01',
  bindings:{...auth.config,ENVIRONMENT:'local',PINTOR_PUBLIC_KEY:example.publicDer},d1Databases:['DB'],r2Buckets:['IMAGES']}));
try {
  const db=await mf.getD1Database('DB');
  for(const name of readdirSync('api/migrations').sort()){
    const sql=readFileSync('api/migrations/'+name,'utf8');
    for(const stmt of sql.split(/;(?!\s*END;)/).filter(s=>s.trim())) await db.prepare(stmt).run();
  }
  const headers={'Cf-Access-Jwt-Assertion':await auth.issue(),'X-Codex':'1','Content-Type':'application/json'};
  const post=body=>mf.dispatchFetch('https://local/api/review',{method:'POST',headers,body:JSON.stringify(body)});
  const {manifest,payload}=example;
  const recipient=createHash('sha256').update(JSON.stringify([auth.config.ACCESS_AUD,auth.config.ACCESS_OWNER])).digest('hex');
  const slot=`private/inbox/local/${recipient}.json`;
  const bucket=await mf.getR2Bucket('IMAGES');
  const inbox=()=>mf.dispatchFetch('https://local/api/inbox',{headers});
  await bucket.put(slot,JSON.stringify(example.file));
  const delivery=await inbox();
  assert.equal(delivery.status,200);
  assert.ok(await delivery.text()===JSON.stringify(example.file));
  const preview=await post({action:'preview',manifest});
  assert.equal(preview.status,200);
  const {ticket}=await preview.json();
  const decisions=await Promise.all(['approve','reject'].map(action=>post({manifest,ticket,action,...(action==='approve'?{payload}:{})})));
  assert.deepEqual(decisions.map(r=>r.status).sort(),[200,409]);
  assert.equal((await inbox()).status,204);
  const second=example.revise({operation:crypto.randomUUID()});
  const retry=await (await post({action:'preview',manifest:second.manifest})).json();
  const body={action:'approve',ticket:retry.ticket,...second};
  // Simula una interrupción entre decisión y guardado. No se pierde el paquete.
  await bucket.put(slot,JSON.stringify({payload:second.payload,issued:second.manifest.issued,signature:second.manifest.signature}));
  await db.prepare("UPDATE pintor_reviews SET state='approve' WHERE ticket=?").bind(retry.ticket).run();
  assert.equal((await inbox()).status,200);
  assert.equal((await post({action:'reject',ticket:retry.ticket,manifest:second.manifest})).status,409);
  for(let i=0;i<2;i++) assert.equal((await post(body)).status,200);
  assert.equal((await inbox()).status,204);
  assert.ok(await bucket.head(slot));
  const list=await (await mf.dispatchFetch('https://local/api/miniatures',{headers})).json();
  assert.equal(list.length,decisions[0].ok?2:1);
  const rows=list.filter(m=>m.id==='hermes-'+second.manifest.operation);
  assert.equal(rows.length,1);
  assert.ok(JSON.stringify(rows[0].guide)===JSON.stringify(second.payload.guide));
  for(const f of second.payload.frames){
    const photo=await mf.dispatchFetch('https://local/api/images/'+f.id,{headers});
    assert.equal(photo.status,200);
    assert.match(photo.headers.get('Cache-Control'),/no-store/);
    assert.ok(Buffer.from(await photo.arrayBuffer()).toString('base64')===f.base64);
  }
  console.log('workerd: firma, carrera de decisiones, reintento, D1 y bytes privados R2 OK');
} finally {await mf.dispose();}
