import {simpleWebP,photoId} from './photo.ts';
import {save} from '../../hermes/save.mjs';

const bytes=value=>new TextEncoder().encode(JSON.stringify(value));
const decode=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
async function hash(value){
  const digest=await crypto.subtle.digest('SHA-256',bytes(value));
  return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
function check(ok){if(!ok) throw Error('Propuesta no válida');}
function fields(obj,required,optional=[]){
  check(obj && Object.getPrototypeOf(obj)===Object.prototype && required.every(k=>Object.hasOwn(obj,k)) &&
    Object.keys(obj).every(k=>required.includes(k)||optional.includes(k)));
}
function list(arr,max,min=1){check(Array.isArray(arr)&&arr.length>=min&&arr.length<=max);return arr;}
function text(s,max=240){check(typeof s==='string' && s && s.trim()===s && s.length<=max && !/[\x00-\x1f\u202a-\u202e]/.test(s));}
const integer=(n,max)=>Number.isInteger(n)&&n>=1&&n<=max;
function validateGuide(g){
  fields(g,['count','light','order','exceptions','zones']);
  check(JSON.stringify(g).length<60000 && integer(g.count,999));
  text(g.light);text(g.order);
  check(g.exceptions[0]==='Recomendación de pintura; no acredita uso real.');
  for(const note of list(g.exceptions,21)) text(note,510);
  const details=new Set();
  for(const z of list(g.zones,12)){
    fields(z,['name','blend','steps','match'],['detail']);
    text(z.name);text(z.blend);check(['exacta','aproximación','limitación'].includes(z.match));
    if('detail' in z) details.add(z.detail);
    for(const s of list(z.steps,8)){
      fields(s,['phase','parts','dilution','how']);
      text(s.phase);text(s.dilution);text(s.how);
      const ids=new Set();
      for(const p of list(s.parts,5)){
        fields(p,['id','brand','name'],['range','code','drops']);
        text(p.brand);text(p.name);text(p.id,80);
        check(/^[A-Za-z0-9._-]+$/.test(p.id)&&!ids.has(p.id));ids.add(p.id);
        if('range' in p) text(p.range);
        if('code' in p) text(p.code);
        check(s.parts.length===1 ? !('drops' in p) : integer(p.drops,99));
      }
    }
  }
  return details;
}
async function draft(payload,manifest){
  fields(payload,['format','operation','name','game','guide','frames','revision']);
  const {revision,...body}=payload;
  check(body.format==='wh-pintor/1' && body.operation===manifest.operation && revision===manifest.revision && await hash(body)===revision);
  const {name,game,guide}=body;
  if(name!=='') text(name);
  if(game!=='') text(game);
  const details=validateGuide(guide);
  const id=`hermes-${body.operation}`, frames=[];
  for(const frame of list(body.frames,13)){
    fields(frame,['id','album','base64']);
    const {album,base64}=frame;
    check(typeof base64==='string' && (frames.length===0 ? album==='reference' : album==='detail'&&details.delete(frame.id)));
    const data=decode(base64);
    check(simpleWebP(data.buffer)&&frame.id===await photoId(id,album,data.buffer));
    frames.push({album,id:frame.id,data});
  }
  check(!details.size);
  return {id,name,game,guide,frames};
}

const ttl=24*60*60*1000;
async function verify(publicKey,recipient,request){
  const {action,manifest:m,ticket,payload}=request;
  check(['preview','approve','reject'].includes(action));
  fields(request,['action','manifest',...(action==='preview'?[]:['ticket']),...(action==='approve'?['payload']:[])]);
  if(action!=='preview') check(typeof ticket==='string'&&ticket.length===36);
  fields(m,['operation','revision','issued','signature']);
  const {operation,revision,issued,signature}=m;
  check(typeof operation==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(operation));
  check(typeof revision==='string'&&/^[a-f0-9]{64}$/.test(revision));
  check(Number.isSafeInteger(issued)&&issued<=Date.now()&&issued+ttl>Date.now());
  check(typeof signature==='string'&&/^[A-Za-z0-9+/]{86}==$/.test(signature)&&btoa(atob(signature))===signature);
  const key=await crypto.subtle.importKey('spki',decode(publicKey),'Ed25519',false,['verify']);
  const message=bytes({format:'wh-pintor/1',operation,revision,issued,recipient});
  check(await crypto.subtle.verify('Ed25519',key,decode(signature),message));
  return action==='approve'?draft(payload,m):null;
}

const limit=5*1024*1024;
export async function verifyEnvelope(raw,publicKey,recipient){
  check(new TextEncoder().encode(raw).length<=limit);
  const {payload,issued,signature}=JSON.parse(raw);
  check(raw===JSON.stringify({payload,issued,signature}));
  const {operation,revision}=payload;
  const manifest={operation,revision,issued,signature};
  await verify(publicKey,recipient,{action:'preview',manifest});
  await draft(payload,manifest);
  return manifest;
}

export async function inbox(c){
  const {ENVIRONMENT:stage,PINTOR_PUBLIC_KEY:key,ACCESS_AUD,IMAGES,DB}=c.env;
  if(!key||typeof stage!=='string'||!/^[a-zA-Z0-9_-]{1,48}$/.test(stage)) return c.body(null,503);
  const owner=c.get('owner'), recipient=await hash([ACCESS_AUD,owner]);
  const object=await IMAGES.get(`private/inbox/${stage}/${recipient}.json`);
  if(!object) return c.body(null,204);
  if(object.size>limit){await object.body.cancel();return c.body(null,413);}
  const data=await object.arrayBuffer();
  let raw,manifest;
  try {
    raw=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(data);
    manifest=await verifyEnvelope(raw,key,recipient);
  } catch {return c.body(null,422);}
  const {operation,revision,issued}=manifest;
  // Una aprobación sin ficha se puede reintentar, nunca volver a decidir.
  const row=await DB.prepare(`SELECT owner,state,revision,issued,
    EXISTS(SELECT 1 FROM miniatures WHERE id=?) AS saved FROM pintor_reviews WHERE operation=?`)
    .bind('hermes-'+operation,operation).first();
  if(row && (row.owner!==owner || row.state==='reject' || row.issued>issued ||
    (row.issued===issued && row.revision!==revision) ||
    (row.state==='approve' && (row.saved || row.revision!==revision)))) return c.body(null,204);
  return c.body(raw,200,{'Content-Type':'application/json'});
}

export async function review(c){
  if(!c.env.PINTOR_PUBLIC_KEY) return c.body(null,503);
  if(c.req.header('Content-Type')!=='application/json') return c.body(null,415);
  const owner=c.get('owner'), db=c.env.DB;
  let request,record;
  try {
    request=await c.req.json();
    record=await verify(c.env.PINTOR_PUBLIC_KEY,await hash([c.env.ACCESS_AUD,owner]),request);
  } catch {return c.body(null,400);}
  const {manifest:{operation,revision,issued},action,ticket}=request;
  if(action==='preview'){
    // Un mismo archivo conserva el ticket. Solo una emisión posterior puede reemplazar una pendiente.
    await db.prepare(`INSERT INTO pintor_reviews VALUES(?,?,?,?,?,'pending')
      ON CONFLICT(operation) DO UPDATE SET revision=excluded.revision,issued=excluded.issued,ticket=excluded.ticket
      WHERE owner=excluded.owner AND issued<excluded.issued AND
        (state='pending' OR (state='approve' AND revision=excluded.revision))`)
      .bind(operation,owner,revision,issued,crypto.randomUUID()).run();
    const row=await db.prepare(`SELECT ticket,state FROM pintor_reviews WHERE operation=? AND owner=? AND revision=? AND issued=? AND state!='reject'`)
      .bind(operation,owner,revision,issued).first();
    return row?c.json(row):c.body(null,409);
  }
  // Punto de decisión linealizable antes de escribir en R2. Solo se puede repetir la misma decisión.
  const result=await db.prepare(`UPDATE pintor_reviews SET state=? WHERE operation=? AND owner=? AND revision=? AND issued=?
    AND ticket=? AND state IN ('pending',?) AND issued>?`)
    .bind(action,operation,owner,revision,issued,ticket,action,Date.now()-ttl).run();
  if(!result.meta.changes) return c.body(null,409);
  if(record) await save(db,c.env.IMAGES,owner,record);
  return c.json({state:action});
}
