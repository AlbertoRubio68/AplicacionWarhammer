#!/usr/bin/env node
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, fields, optionalIdentity, recipe, text } from './intake.mjs';
import { renderFrames } from '../../frontend/scripts/frames.mjs';
import { simpleWebP, photoId } from '../api/src/photo.ts';

const columns='id, marca, gama, referencia, nombre';
const confirmed="estado COLLATE BINARY = 'confirmada_alberto' AND id > 0";

function projectInventory() {
  const folder=fileURLToPath(new URL('../../../.private',import.meta.url));
  check(lstatSync(folder).isDirectory());
  const path=join(folder,'inventario.sqlite3');
  const info=lstatSync(path);
  check(info.isFile() && info.nlink===1 && info.size>0);
  return path;
}

function inventory(read, fixture) {
  const db=new DatabaseSync(fixture ?? projectInventory(),{readOnly:true,allowExtension:false});
  try {
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON; BEGIN');
    check(db.prepare("PRAGMA main.table_list('pinturas')").get()?.type==='table');
    const schema=db.prepare("PRAGMA main.table_info('pinturas')").all();
    const key=schema.find(c=>c.name==='id');
    const legacy=!!fixture && key?.type==='TEXT';
    check(legacy || (key?.type==='INTEGER' && key.pk===1 && schema.filter(c=>c.pk).length===1));
    for (const name of ['marca','gama','referencia','nombre','estado']) check(schema.some(c=>c.name===name));
    return read(db,legacy);
  } finally { db.close(); }
}

function paint({id,marca,gama,referencia,nombre}) {
  const result={id:String(id),brand:text(marca),name:text(nombre)};
  if (optionalIdentity(gama)) result.range=text(gama);
  if (optionalIdentity(referencia)) result.code=text(referencia);
  return result;
}

function byId(db,legacy) {
  const filter=legacy ? "estado COLLATE BINARY IN ('confirmada_alberto','confirmada','confirmado')" : confirmed;
  const query=db.prepare(`SELECT ${columns} FROM main.pinturas WHERE id = ? AND ${filter} LIMIT 2`);
  query.setReadBigInts(true);
  const cache=new Map();
  return {get(id) {
    check(text(id)===id && (legacy ? /^[a-zA-Z0-9._-]{1,80}$/ : /^[1-9][0-9]{0,18}$/).test(id));
    if (!cache.has(id)) {
      const rows=query.all(id);
      check(rows.length===1 && String(rows[0].id)===id);
      cache.set(id,paint(rows[0]));
    }
    return cache.get(id);
  }};
}

// Solo llamadas de datos. No exponer el proceso, la conexión ni errores SQLite.
export function guideTools() {
  function consult(read) {
    try { return inventory(read); }
    catch { throw Error('Consulta no disponible'); }
  }
  return Object.freeze({
    get:id=>consult(db=>byId(db,false).get(id)),
    search:term=>consult(db=>{
      check(text(term)===term && term.length<=64 && /[\p{L}\p{N}].*[\p{L}\p{N}]/u.test(term));
      const query=db.prepare(`SELECT ${columns} FROM main.pinturas WHERE ${confirmed} AND
        (instr(lower(nombre),lower(?)) OR instr(lower(marca),lower(?)) OR
         instr(lower(gama),lower(?)) OR instr(lower(referencia),lower(?))) ORDER BY id LIMIT 8`);
      query.setReadBigInts(true);
      return query.all(term,term,term,term).map(paint);
    })
  });
}

async function prepare(project, dir, output, recipient, ...extra) {
  const issued=Date.now();
  check(recipient===undefined || /^[a-f0-9]{64}$/.test(recipient));
  check(!extra.length && /^\.wh-pintor-[A-Za-z0-9_-]{6,64}$/.test(dir) && /^[a-zA-Z0-9_-]{1,64}\.json$/.test(output));
  const base = fileURLToPath(new URL(`../../../${dir}`,import.meta.url));
  const folder = lstatSync(base);
  check(folder.isDirectory() && !(folder.mode & 0o077) && folder.uid===process.getuid());
  function local(name,max) {
    const path=join(base,name);
    const info=lstatSync(path);
    check(info.isFile() && info.nlink===1 && info.size>0 && info.size<=max);
    return path;
  }
  const request=JSON.parse(readFileSync(local('request.json',128*1024),'utf8'));
  fields(request,['operation','count','name','game','guide']);
  const {operation,count,guide:input}=request;
  check(typeof operation==='string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(operation));
  check(Number.isInteger(count) && count>0 && count<=999);
  const name=optionalIdentity(request.name), game=optionalIdentity(request.game);
  const supplied = input.zones.map(zone=>{
    if (!Object.hasOwn(zone,'detail')) return false;
    check(zone.detail===true && !Object.hasOwn(zone,'focus'));
    delete zone.detail;
    return true;
  });
  const fixture=project ? undefined : local('pinturas.sqlite',Infinity);
  const guide=inventory((db,legacy)=>recipe(input,byId(db,legacy),count),fixture);
  guide.zones.forEach((zone,i)=>{ zone.match=input.zones[i].match; });
  let remaining=32*1024*1024;
  function image(file) {
    const bytes=new Uint8Array(readFileSync(local(file,Math.min(remaining,12*1024*1024))));
    check(simpleWebP(bytes.buffer));
    remaining-=bytes.length;
    return bytes;
  }
  const pixels=await renderFrames(image('reference.webp'),input.zones.map(z=>z.focus));
  const frames=[];
  for (let i=0;i<pixels.length;i++) {
    const data=supplied[i-1] ? (await renderFrames(image(`detail-${i}.webp`),[]))[0] : pixels[i];
    if (!data) continue;
    const album=i ? 'detail' : 'reference';
    const id=await photoId(`hermes-${operation}`,album,data.buffer);
    if (i) guide.zones[i-1].detail=id;
    if (!frames.some(f=>f.id===id)) frames.push({id,album,base64:data.toBase64()});
  }
  check(JSON.stringify(guide).length<60000);
  const payload={format:'wh-pintor/1',operation,name,game,guide,frames};
  const revision=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  let result={...payload,revision};
  if (recipient) {
    const key=createPrivateKey(readFileSync(0));
    check(key.asymmetricKeyType==='ed25519');
    const message=JSON.stringify({format:payload.format,operation,revision,issued,recipient});
    const signature=sign(null,Buffer.from(message),key).toString('base64');
    result={payload:result,issued,signature};
    check(Buffer.byteLength(JSON.stringify(result))<=5*1024*1024);
  }
  writeFileSync(join(base,output),JSON.stringify(result),{flag:'wx',mode:0o600});
}

if (import.meta.main) try {
  const args=process.argv.slice(2);
  if (args[0]==='--verify') {
    check(args.length===1);
    const result=inventory(db=>db.prepare(`SELECT count(*) AS confirmed FROM main.pinturas WHERE ${confirmed}`).get());
    process.stdout.write(JSON.stringify(result)+'\n');
  } else if (args[0]==='--prepare') await prepare(true,...args.slice(1));
  else await prepare(false,...args);
}
catch {
  process.stderr.write('No se pudo preparar la propuesta privada.\n');
  process.exitCode=1;
}
