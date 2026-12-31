import { renderFrames } from '../../frontend/scripts/frames.mjs';
import { photoId } from '../api/src/photo.ts';
import { save } from './save.mjs';
import { verifyWithJwks } from 'hono/jwt';

function check(ok) {
  if (!ok) throw Error('Propuesta no válida');
}
function text(value) {
  check(typeof value==='string' && value.trim() && value.length<=240 && !/[\x00-\x1f\u202a-\u202e]/.test(value));
  return value.trim();
}
function optionalIdentity(value) {
  if (value == null || (typeof value==='string' && !value.trim())) return '';
  return text(value);
}
function fields(value,keys) {
  check(value && Object.getPrototypeOf(value)===Object.prototype && Object.keys(value).every(k=>keys.includes(k)));
}
function list(values,max,min=1) {
  check(Array.isArray(values) && values.length>=min && values.length<=max && Object.keys(values).length===values.length);
  return values;
}
function palette(inventory) {
  const paints = new Map();
  for (const {confirmed,id,brand,name,code,color} of inventory) {
    if (confirmed !== true) continue;
    check(text(id)===id && !paints.has(id) && /^#[a-f\d]{6}$/i.test(text(color)));
    paints.set(id, {id,brand:text(brand),name:text(name),color,...(code ? {code:text(code)} : {})});
  }
  return paints;
}

function recipe(input, paints, count) {
  fields(input,['light','order','exceptions','zones']);
  const exceptions = ['Recomendación de pintura; no acredita uso real.', ...list(input.exceptions,8,0).map(text)];
  const zones = list(input.zones,12).map(zone=>{
    fields(zone,['name','blend','match','note','focus','steps']);
    const name = text(zone.name);
    check(['exacta','aproximación','limitación'].includes(zone.match));
    if (zone.match!=='exacta' || zone.note) exceptions.push(`${name} · ${zone.match}: ${text(zone.note)}`);
    if (zone.focus!=null) check(list(zone.focus,2,2).every(n=>Number.isFinite(n) && n>=0 && n<=1));
    const steps = list(zone.steps,8).map(step=>{
      fields(step,['phase','parts','dilution','how']);
      const parts = list(step.parts,5).map(part=>{
        fields(part,['id','drops']);
        const paint = paints.get(part.id);
        check(paint);
        if (step.parts.length===1) check(part.drops===undefined);
        else check(Number.isInteger(part.drops) && part.drops>0 && part.drops<=99);
        return {...paint,...(part.drops ? {drops:part.drops} : {})};
      });
      check(new Set(parts.map(p=>p.id)).size===parts.length);
      return {phase:text(step.phase),parts,dilution:text(step.dilution),how:text(step.how)};
    });
    return {name,blend:text(zone.blend),steps};
  });
  return {count,exceptions,light:text(input.light),order:text(input.order),zones};
}

export { check, fields, optionalIdentity, recipe, text };

// El anfitrión conserva decide. Solo agent se registra como herramientas del modelo.
export function intakeHost(db, images, config) {
  const {ACCESS_OWNER:owner,ACCESS_ISSUER:iss,ACCESS_JWKS,DECISION_AUD:aud} = config;
  check(owner && iss && aud && aud!==config.ACCESS_AUD);
  const keys = JSON.parse(ACCESS_JWKS).keys;
  const sessions = new Map();
  return input => {
    const facts = structuredClone(input);
    const {operation,count,reference} = facts;
    check(owner && /^[a-f0-9-]{36}$/.test(text(operation)) && Number.isInteger(count) && count>0 && count<=999);
    const id = `hermes-${operation}`;
    const name = optionalIdentity(facts.name), game = optionalIdentity(facts.game);
    const paints = palette(facts.inventory);
    const session = {};
    check(!sessions.get(id)?.approved);
    sessions.set(id,session);
    const current = () => sessions.get(id)===session;

    async function propose(value) {
      check(current() && !session.approved);
      session.draft = null;
      const revision = session.latest = crypto.randomUUID();
      const input = structuredClone(value);
      const guide = recipe(input,paints,count);
      const pixels = await renderFrames(reference,input.zones.map(z=>z.focus));
      const frames = [];
      for (const [i,data] of pixels.entries()) {
        if (!data) continue;
        const album = i ? 'detail' : 'reference';
        const key = await photoId(id,album,data.buffer);
        if (i) guide.zones[i-1].detail = key;
        if (!frames.some(f=>f.id===key)) frames.push({id:key,album,data});
      }
      check(current() && revision===session.latest && JSON.stringify(guide).length<60000);
      session.draft = {revision,id,name,game,guide,frames};
      return {revision};
    }
    function preview(revision) {
      check(current() && session.draft && session.draft.revision===revision);
      session.presented = revision;
      return structuredClone(session.draft);
    }
    async function decide(revision,action,proof) {
      const claims = await verifyWithJwks(proof,{
        keys,allowedAlgorithms:['RS256'],verification:{iss,aud},
      });
      check(claims.sub===owner && claims.type==='decision' && typeof claims.exp==='number' &&
        claims.revision===revision && claims.action===action);
      check(current() && session.presented===revision && revision===session.latest && !!revision);
      if (action==='RECHAZAR' && !session.approved) {
        sessions.delete(id);
        return null;
      }
      check(action==='APROBAR');
      session.approved = true;
      if (!session.result) {
        session.result = save(db,images,owner,session.draft).then(saved=>{
          session.draft = null;
          return saved;
        }).catch(error=>{
          session.result = null;
          throw error;
        });
      }
      return session.result;
    }
    return {agent:Object.freeze({inventory:()=>structuredClone([...paints.values()]),propose}),preview,decide};
  };
}
