import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {basename,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {sample,proposal} from './proposal.mjs';

export function signedExample() {
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  const publicDer=publicKey.export({format:'der',type:'spki'}).toString('base64');
  const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const recipient=digest(['codex-test','owner-test']);
  const dir=mkdtempSync(fileURLToPath(new URL('../../../.wh-pintor-',import.meta.url)));
  try {
    const db=new DatabaseSync(join(dir,'pinturas.sqlite'));
    db.exec(`CREATE TABLE pinturas(id TEXT PRIMARY KEY,marca,gama,referencia,nombre,estado);
      INSERT INTO pinturas VALUES ('blue','Demo','Mate','A1','Azul','confirmada'),('ivory','Demo',NULL,NULL,'Marfil','confirmada'),('gold','OCULTO',NULL,NULL,'OCULTO','confirmada')`);
    db.close();
    const {operation,reference}=sample();
    writeFileSync(join(dir,'reference.webp'),reference);
    writeFileSync(join(dir,'request.json'),JSON.stringify({operation,guide:proposal(),count:3}));
    execFileSync(process.execPath,[fileURLToPath(new URL('../hermes/connector.mjs',import.meta.url)),basename(dir),'signed.json',recipient],{input:privateKey.export({format:'pem',type:'pkcs8'})});
    const file=JSON.parse(readFileSync(join(dir,'signed.json'),'utf8'));
    const {payload,issued,signature}=file;
    const manifest={operation,revision:payload.revision,issued,signature};
    function revise(changes={},time=Date.now(),target=recipient) {
      const {revision:old,...body}={...payload,...changes};
      if(body.operation!==operation){
        body.guide=structuredClone(body.guide);
        body.frames=body.frames.map(frame=>{
          const id='shot_'+createHash('sha256').update(JSON.stringify(['hermes-'+body.operation,frame.album])).update(Buffer.from(frame.base64,'base64')).digest('hex');
          for(const zone of body.guide.zones) if(zone.detail===frame.id) zone.detail=id;
          return {...frame,id};
        });
      }
      const revision=digest(body);
      const data={format:body.format,operation:body.operation,revision,issued:time,recipient:target};
      return {manifest:{operation:body.operation,revision,issued:time,signature:sign(null,Buffer.from(JSON.stringify(data)),privateKey).toString('base64')},payload:{...body,revision}};
    }
    return {publicDer,file,manifest,payload,revise};
  } finally {rmSync(dir,{recursive:true,force:true});}
}
