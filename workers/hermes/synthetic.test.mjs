import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('DEV: firma por stdin, 7 zonas y 40 pasos sintéticos verificables',()=>{
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const pub=publicKey.export({format:'der',type:'spki'}).toString('base64');
  const recipient=createHash('sha256').update('prueba').digest('hex');
  const run=(args,input)=>spawnSync(process.execPath,[fileURLToPath(new URL('./synthetic.mjs',import.meta.url)),...args],{input,encoding:'utf8'});
  const build=run(['--build',recipient],privateKey.export({format:'pem',type:'pkcs8'}));
  assert.equal(build.status,0);
  const {zones}=JSON.parse(build.stdout).payload.guide;
  assert.equal(zones.length,7);
  const steps=zones.flatMap(z=>z.steps);
  assert.equal(steps.length,40);
  assert.ok(steps.flatMap(s=>s.parts).every(p=>p.id.startsWith('test-')));
  const verify=['--verify',recipient,pub];
  assert.equal(run(verify,build.stdout).status,0);
  assert.equal(run(verify,build.stdout.replace('test-','fake-')).status,1);
  assert.equal(run(['--verify','0'.repeat(64),pub],build.stdout).status,1);
  assert.equal(run(['--build',recipient],'').status,1);
});
