// Exclusivo para DEV. Sin inventario, red ni entradas de contenido del agente.
import {createHash,createPrivateKey,createPublicKey,randomUUID,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {photoId} from '../api/src/photo.ts';
import {verifyEnvelope} from '../api/src/review.mjs';

async function sample(operation){
  const frames=[];
  for(const album of ['reference','detail']){
    const data=new Uint8Array(readFileSync(new URL(`../test/unit${album==='detail'?'-detail':''}.webp`,import.meta.url)));
    const id=await photoId('hermes-'+operation,album,data.buffer);
    frames.push({id,album,base64:data.toBase64()});
  }
  const phases=['Base','Sombra','Medio tono','Luz','Perfilado','Veladura'];
  const zones=['Capa','Escudo','Armadura','Botas','Cinto','Rostro','Peana'].map((name,i)=>({
    name,match:'aproximación',blend:'Suaviza los bordes con el tono medio.',
    ...(i===0?{detail:frames[1].id}:{}),
    steps:phases.slice(0,i<5?6:5).map((phase,j)=>({
      phase,parts:[{id:`test-${i+1}-${j+1}`,brand:'Demo',name:`Tono ${i+1}.${j+1}`}],
      dilution:'Una gota de agua.',how:`Aplica ${phase.toLowerCase()} en capas finas.`
    }))
  }));
  const guide={count:5,light:'Cenital',order:'De la capa a la peana.',
    exceptions:['Recomendación de pintura; no acredita uso real.','Ensayo sintético DEV.'],zones};
  const body={format:'wh-pintor/1',operation,name:'Patrulla de prueba',game:'Demo',guide,frames};
  return {...body,revision:createHash('sha256').update(JSON.stringify(body)).digest('hex')};
}

try {
  const [mode,recipient,pub,...extra]=process.argv.slice(2);
  if(extra.length||!/^[a-f0-9]{64}$/.test(recipient)) throw Error();
  if(mode==='--build'&&pub===undefined){
    const key=createPrivateKey(readFileSync(0));
    if(key.asymmetricKeyType!=='ed25519') throw Error();
    const payload=await sample(randomUUID());
    const {format,operation,revision}=payload,issued=Date.now();
    const message=Buffer.from(JSON.stringify({format,operation,revision,issued,recipient}));
    const signature=sign(null,message,key).toString('base64');
    const raw=JSON.stringify({payload,issued,signature});
    await verifyEnvelope(raw,createPublicKey(key).export({format:'der',type:'spki'}).toString('base64'),recipient);
    process.stdout.write(raw);
  } else if(mode==='--verify'&&pub){
    const raw=readFileSync(0,'utf8');
    const {operation,revision}=await verifyEnvelope(raw,pub,recipient);
    if((await sample(operation)).revision!==revision) throw Error();
    process.stdout.write('DEV: 7 zonas, 40 pasos. Firma y contenido válidos.\n');
  } else throw Error();
} catch {
  process.stderr.write('Paquete de prueba no válido.\n');process.exitCode=1;
}
