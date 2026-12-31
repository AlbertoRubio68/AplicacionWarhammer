import test from 'node:test';
import { generateKeyPairSync, verify } from 'node:crypto';

test('firma solo el resultado resuelto para el destinatario',t=>{
  const {path,run}=example(t);
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  const recipient='a'.repeat(64);
  assert.equal(run('signed.json',recipient,privateKey).status,0);
  const {payload,issued,signature}=JSON.parse(readFileSync(path('signed.json'),'utf8'));
  const {format,operation,revision,...rest}=payload;
  assert.equal(format,'wh-pintor/1');
  assert.ok(verify(null,Buffer.from(JSON.stringify({format,operation,revision,issued,recipient})),publicKey,Buffer.from(signature,'base64')));
  assert.equal(run().status,0);
  assert.deepEqual(payload,JSON.parse(readFileSync(path('proposal.json'),'utf8')));
});
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, symlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { proposal } from '../test/proposal.mjs';
import { simpleWebP, photoId } from '../api/src/photo.ts';

function example(t) {
  const dir = mkdtempSync(fileURLToPath(new URL('../../../.wh-pintor-',import.meta.url)));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path = name=>join(dir,name);
  const db = new DatabaseSync(path('pinturas.sqlite'));
  db.exec(`CREATE TABLE pinturas(id TEXT PRIMARY KEY, marca TEXT, gama TEXT, referencia TEXT, nombre TEXT, estado TEXT, privado TEXT);
    INSERT INTO pinturas VALUES ('blue','Demo','Mate','A1','Azul','confirmada','OCULTO'),
    ('ivory','Demo',NULL,NULL,'Marfil','confirmada','OCULTO'),('gold','Demo',NULL,NULL,'OCULTO','confirmada',NULL),
    ('wait','Demo',NULL,NULL,'OCULTO','pendiente',NULL),('other','Demo',NULL,NULL,'OCULTO','desconocido',NULL);`);
  db.close();
  for (const [source,target] of [['photo','reference'],['photo-detail','detail-1']])
    copyFileSync(new URL(`../test/${source}.webp`,import.meta.url),path(`${target}.webp`));
  const guide = proposal();
  delete guide.zones[0].focus;
  guide.zones[0].detail = true;
  const request = {operation:'11111111-2222-4333-8444-555555555555',count:3,guide};
  function run(out='proposal.json',recipient,key) {
    writeFileSync(path('request.json'),JSON.stringify(request));
    return spawnSync(process.execPath,[fileURLToPath(new URL('./connector.mjs',import.meta.url)),basename(dir),out,...(recipient?[recipient]:[])],{encoding:'utf8',input:key?.export({format:'pem',type:'pkcs8'})});
  }
  return {path,run,request};
}

test('ejemplo sintético: SQLite → propuesta mínima privada, repetible y ligada al contenido',async t=>{
  const {path,run,request}=example(t);
  const before=readFileSync(path('pinturas.sqlite'));
  const result=run();
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout,'');
  const file=path('proposal.json');
  assert.equal(statSync(file).mode & 0o777,0o600);
  const raw=readFileSync(file,'utf8');
  assert.doesNotMatch(raw,/OCULTO|gold|sqlite|owner|approved|color|estado/);
  const p=JSON.parse(raw);
  assert.equal(p.operation,request.operation);
  assert.match(p.revision,/^[0-9a-f]{64}$/);
  assert.equal(p.guide.count,3);
  assert.deepEqual(p.guide.zones[0].steps[1].parts[0],{id:'blue',brand:'Demo',range:'Mate',code:'A1',name:'Azul',drops:2});
  assert.equal(p.frames.length,2);
  assert.equal(p.guide.zones[0].detail,p.frames[1].id);
  for (const frame of p.frames) {
    const bytes=Uint8Array.fromBase64(frame.base64);
    assert(simpleWebP(bytes.buffer));
    assert.equal(frame.id,await photoId(`hermes-${p.operation}`,frame.album,bytes.buffer));
  }
  assert.equal(run('again.json').status,0);
  assert.equal(readFileSync(path('again.json'),'utf8'),raw);
  request.count++;
  assert.equal(run('changed.json').status,0);
  assert.notEqual(JSON.parse(readFileSync(path('changed.json'))).revision,p.revision);
  assert.deepEqual(readFileSync(path('pinturas.sqlite')),before);
});

function refused(result) {
  assert.equal(result.status,1);
  assert.equal(result.stdout,'');
  assert.equal(result.stderr,'No se pudo preparar la propuesta privada.\n');
}

test('sin consultas libres, estados no confirmados, datos ajenos ni autorización del agente',t=>{
  const {path,run,request}=example(t);
  const part=request.guide.zones[0].steps[0].parts[0];
  for (const id of ['wait','other','missing',"blue' OR 1=1 --",'']) {
    part.id=id;
    refused(run());
  }
  part.id='blue';
  for (const key of ['owner','approved','inventory','revision','token']) {
    request[key]='OCULTO';
    refused(run());
    delete request[key];
  }
  request.count=0;
  refused(run());
  request.count=1;
  request.guide.zones[0].steps[1].parts[0].drops=-1;
  refused(run());
  assert(!existsSync(path('proposal.json')));
});

test('no sustituye archivos ni admite rutas, enlaces o WebP falsos',t=>{
  const {path,run}=example(t);
  refused(run('../escape.json'));
  refused(run('request.json'));
  assert.equal(JSON.parse(readFileSync(path('request.json'))).count,3);
  writeFileSync(path('detail-1.webp'),'OCULTO');
  refused(run());
  rmSync(path('reference.webp'));
  symlinkSync('detail-1.webp',path('reference.webp'));
  refused(run());
  assert(!existsSync(path('proposal.json')));
});

test('conserva coincidencia exacta y genera detalle desde foco sin muestra inventada',t=>{
  const {path,request,run}=example(t);
  const zone=request.guide.zones[0];
  delete zone.detail;
  delete zone.note;
  zone.focus=[0.2,0.5];
  zone.match='exacta';
  assert.equal(run().status,0);
  const saved=JSON.parse(readFileSync(path('proposal.json'))).guide.zones[0];
  assert(saved.detail);
  assert.equal(saved.match,'exacta');
});
