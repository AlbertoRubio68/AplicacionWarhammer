import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync, verify } from 'node:crypto';
import { proposal } from '../test/proposal.mjs';

// El módulo se ejecuta en otro árbol, nunca contra el proyecto de origen.
function replica(t) {
  const root=mkdtempSync(join(import.meta.dirname,'fin01-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const repo=join(root,'repo');
  for (const file of ['workers/hermes/connector.mjs','workers/hermes/intake.mjs','workers/hermes/save.mjs',
    'workers/api/src/photo.ts','frontend/scripts/frames.mjs']) {
    mkdirSync(dirname(join(repo,file)),{recursive:true});
    copyFileSync(join(import.meta.dirname,'../..',file),join(repo,file));
  }
  for (const area of ['frontend','workers']) symlinkSync(join(import.meta.dirname,'../..',area,'node_modules'),join(repo,area,'node_modules'));
  mkdirSync(join(root,'.private'),{mode:0o700});
  const file=join(root,'.private/inventario.sqlite3');
  const db=new DatabaseSync(file);
  db.exec('CREATE TABLE pinturas(id INTEGER PRIMARY KEY, marca TEXT, gama TEXT, referencia TEXT, nombre TEXT, estado TEXT)');
  const insert=db.prepare('INSERT INTO pinturas VALUES (?, ?, NULL, NULL, ?, ?)');
  for (const [i,state] of ['confirmada_alberto','identificada_foto','pendiente','desconocido',null,'confirmada_alberto ','confirmada_alberto'].entries())
    insert.run(i+1,'Demo',i===0?'Azul':i===6?'Marfil':'OCULTO',state);
  db.close();
  const cli=join(repo,'workers/hermes/connector.mjs');
  const run=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd:repo,encoding:'utf8',input:''});
  const lot='.wh-pintor-ABC123';
  const path=name=>join(root,lot,name);
  mkdirSync(path(''),{mode:0o700});
  copyFileSync(new URL('../test/photo.webp',import.meta.url),path('reference.webp'));
  const guide=proposal();
  for (const step of guide.zones[0].steps) for (const part of step.parts) part.id=part.id==='blue'?'1':'7';
  const request={operation:crypto.randomUUID(),count:1,guide};
  const submit=(...args)=>{
    writeFileSync(path('request.json'),JSON.stringify(request));
    return run(...args,lot,'out.json');
  };
  return {file,cli,run,request,path,submit};
}

test('INT-01 reconoce el literal de la réplica INTEGER',t=>{
  const {file,path,submit}=replica(t);
  copyFileSync(file,path('pinturas.sqlite'));
  assert.equal(submit().status,0);
});

test('verificación agregada, sin aceptar rutas, enlaces ni vistas',t=>{
  const {run,file}=replica(t);
  const before=readFileSync(file);
  const result=run('--verify');
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout,'{"confirmed":2}\n');
  assert.equal(result.stderr,'');
  assert.deepEqual(readFileSync(file),before);
  assert.equal(run('--verify',file).status,1);
  const db=new DatabaseSync(file);
  db.exec('ALTER TABLE pinturas RENAME TO otra; CREATE VIEW pinturas AS SELECT * FROM otra');
  db.close();
  assert.equal(run('--verify').status,1);
  rmSync(file);
  symlinkSync('inexistente',file);
  assert.equal(run('--verify').status,1);
});

test('contrato de guía: ids canónicos y búsqueda literal limitada',async t=>{
  const {cli,file}=replica(t);
  const {guideTools}=await import(cli);
  assert.equal(typeof guideTools,'function');
  const tools=guideTools();
  assert.deepEqual(Object.keys(tools),['get','search']);
  assert.deepEqual(tools.get('1'),{id:'1',brand:'Demo',name:'Azul'});
  for (const id of ['2','3','4','5','6','01','+1','1.0','1e0',' 1','0','-1','1\n',1,null,'9223372036854775808']) assert.throws(()=>tools.get(id));
  assert.deepEqual(tools.search('azu'),[tools.get('1')]);
  assert.deepEqual(tools.search('OCULTO'),[]);
  for (const q of ['', ' ', 'a', '%_', 'a'.repeat(65)]) assert.throws(()=>tools.search(q));
  const db=new DatabaseSync(file);
  for (let i=10;i<24;i++) db.prepare("INSERT INTO pinturas VALUES (?, 'Demo', NULL,NULL,'Azul','confirmada_alberto')").run(i);
  db.close();
  assert.equal(tools.search('Demo').length,8);
});

test('preparación de anfitrión: revalida toda la guía, no decide ni usa la base del lote',t=>{
  const {request,path,submit,file,cli}=replica(t);
  const before=readFileSync(file);
  const part=request.guide.zones[0].steps[1].parts[1];
  for (const id of ['2','3','4','07',7,'8']) {
    part.id=id;
    const r=submit('--prepare');
    assert.equal(r.status,1);
    assert.equal(r.stdout,'');
    assert.equal(r.stderr,'No se pudo preparar la propuesta privada.\n');
    assert(!existsSync(path('out.json')));
  }
  part.id='7';
  request.approved=true;
  assert.equal(submit('--prepare').status,1);
  delete request.approved;
  writeFileSync(path('pinturas.sqlite'),'OCULTO');
  const result=submit('--prepare');
  assert.equal(result.status,0,result.stderr);
  assert.equal(result.stdout,'');
  const raw=readFileSync(path('out.json'),'utf8');
  assert.doesNotMatch(raw,/OCULTO|estado|approved|confirmada_alberto/);
  assert.equal(JSON.parse(raw).guide.zones[0].steps[1].parts[1].name,'Marfil');
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  const recipient='b'.repeat(64);
  const signed=spawnSync(process.execPath,[cli,'--prepare','.wh-pintor-ABC123','signed.json',recipient],
    {input:privateKey.export({format:'pem',type:'pkcs8'}),encoding:'utf8'});
  assert.equal(signed.status,0,signed.stderr);
  assert.equal(signed.stdout,'');
  const {payload,issued,signature}=JSON.parse(readFileSync(path('signed.json')));
  assert.deepEqual(payload,JSON.parse(raw));
  const {format,operation,revision}=payload;
  assert(verify(null,Buffer.from(JSON.stringify({format,operation,revision,issued,recipient})),publicKey,Buffer.from(signature,'base64')));
  assert.deepEqual(readFileSync(file),before);
});
