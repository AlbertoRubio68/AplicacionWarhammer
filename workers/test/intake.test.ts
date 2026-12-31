import { afterAll, beforeAll, expect, it } from 'vitest';
import { localWorker } from './local.mjs';
import { sample, proposal } from './proposal.mjs';

async function list(sub='owner-test') {
  const headers={'Cf-Access-Jwt-Assertion':await env.issue({sub})};
  const res=await env.API.fetch(new Request('https://local.invalid/api/miniatures',{headers}));
  expect(res.status).toBe(200);
  return await res.json() as any[];
}

let env: Awaited<ReturnType<typeof localWorker>>;
beforeAll(async()=>{ env=await localWorker(); });
afterAll(async()=>env.dispose());

it('solo expone paleta confirmada y propuesta; no delega la decisión', async()=>{
  const { agent }=env.intake(sample());
  expect(Object.keys(agent).sort()).toEqual(['inventory','propose']);
  const paints=agent.inventory();
  expect(paints.map((p:{id:string})=>p.id)).toEqual(['blue','ivory']);
  paints.pop();
  expect(agent.inventory()).toHaveLength(2);
});

it('presenta encuadre y receta sin alta; solo guarda la revisión aprobada una vez',async()=>{
  const facts=sample();
  const {agent,preview,decide}=env.intake(facts);
  const before=await list();
  const {revision}=await agent.propose(proposal());
  const proof=await env.decision(revision,'APROBAR');
  await expect(decide(revision,'APROBAR',proof)).rejects.toThrow();
  const draft=preview(revision);
  expect(draft.frames).toHaveLength(2);
  expect(draft.frames[1].data.length).toBeLessThan(draft.frames[0].data.length);
  expect(await list()).toEqual(before);
  const approve=()=>decide(draft.revision,'APROBAR',proof);
  const [id,again]=await Promise.all([approve(),approve()]);
  expect(again).toBe(id);
  expect(await approve()).toBe(id);
  const rows=await list();
  expect(rows).toHaveLength(before.length+1);
  expect(rows[0]).toMatchObject({id,name:facts.name,status:'en_curso',marks:{},guide:draft.guide});
  expect(rows[0].photos).toHaveLength(2);
  expect(rows[0].guide.zones[0].steps[0].parts[0].name).toBe('Azul río');
  expect(rows[0].guide.exceptions.join(' ')).toContain('aproximación');
});

it('descarta el rechazo y no acepta una aprobación obsoleta ni implícita',async()=>{
  const before=await list();
  const {agent,preview,decide}=env.intake(sample());
  const first=await agent.propose(proposal());
  preview(first.revision);
  const next=await agent.propose({...proposal(),light:'Luz izquierda.'});
  preview(next.revision);
  const stale=await env.decision(first.revision,'APROBAR');
  const reject=await env.decision(next.revision,'RECHAZAR');
  await expect(decide(first.revision,'APROBAR',stale)).rejects.toThrow();
  await expect(decide(next.revision,'sí',await env.decision(next.revision,'sí'))).rejects.toThrow();
  for(const jwt of ['',stale,reject,await env.issue(),await env.decision(next.revision,'APROBAR',{sub:'other'}),
    await env.decision(next.revision,'APROBAR',{exp:1})]) {
    await expect(decide(next.revision,'APROBAR',jwt)).rejects.toThrow();
  }
  expect(await decide(next.revision,'RECHAZAR',reject)).toBeNull();
  await expect(decide(next.revision,'APROBAR',await env.decision(next.revision,'APROBAR'))).rejects.toThrow();
  expect(await list()).toEqual(before);
});

it('una corrección inválida invalida la anterior y nunca acredita uso o pinturas no confirmadas',async()=>{
  const {agent,preview,decide}=env.intake(sample());
  const draft=await agent.propose(proposal());
  preview(draft.revision);
  const proof=await env.decision(draft.revision,'APROBAR');
  const bad=proposal();
  bad.zones[0].steps[0].parts[0].id='gold';
  await expect(agent.propose(bad)).rejects.toThrow();
  await expect(decide(draft.revision,'APROBAR',proof)).rejects.toThrow();
  for (const field of ['used','approval','owner','marks','inventory']) {
    await expect(agent.propose({...proposal(),[field]:true})).rejects.toThrow();
  }
  await expect(agent.propose({...proposal(),zones:[]})).rejects.toThrow();
  const incomplete=proposal();
  incomplete.zones[0].note='';
  await expect(agent.propose(incomplete)).rejects.toThrow();
});

it('el agente no recibe copias de fotos privadas y no puede alterar la vista de aprobación',async()=>{
  const {agent,preview}=env.intake(sample());
  const result=await agent.propose(proposal());
  expect(Object.keys(result)).toEqual(['revision']);
  const copy=preview(result.revision);
  copy.guide.light='Otro valor';
  expect(preview(result.revision).guide.light).toBe('Luz alta.');
});

it.each([undefined,'','Demo'])('conserva el nombre al proponer con juego %j',async game=>{
  const {game:original,...facts}=sample();
  const {agent,preview}=env.intake(game===undefined ? facts : {...facts,game});
  const {revision}=await agent.propose(proposal());
  expect(preview(revision)).toMatchObject({name:facts.name,game:game ?? ''});
});

it('omite nombre y juego sin inventarlos ni duplicar al reintentar con vacíos',async()=>{
  const {name,game,...facts}=sample();
  const before=await list();
  const {agent,preview,decide}=env.intake(facts);
  const {revision}=await agent.propose(proposal());
  expect(preview(revision)).toMatchObject({name:'',game:''});
  expect(await list()).toEqual(before);
  const id=await decide(revision,'APROBAR',await env.decision(revision,'APROBAR'));
  const retry=env.newHost()({...facts,name:'  ',game:''});
  const next=await retry.agent.propose(proposal());
  retry.preview(next.revision);
  expect(await retry.decide(next.revision,'APROBAR',await env.decision(next.revision,'APROBAR'))).toBe(id);
  const rows=await list();
  expect(rows).toHaveLength(before.length+1);
  expect(rows.find(row=>row.id===id)).toMatchObject({name:'',game:''});
});

it('reintento con otro anfitrión no duplica ni sustituye una ficha',async()=>{
  const facts=sample();
  const before=await list();
  async function submit(name:string) {
    const {agent,preview,decide}=env.newHost()({...facts,name});
    const {revision}=await agent.propose(proposal());
    preview(revision);
    return decide(revision,'APROBAR',await env.decision(revision,'APROBAR'));
  }
  const id=await submit(facts.name);
  expect(await submit(facts.name)).toBe(id);
  await expect(submit('Otra ficha')).rejects.toThrow('Operación ya utilizada');
  expect(await list()).toHaveLength(before.length+1);
});