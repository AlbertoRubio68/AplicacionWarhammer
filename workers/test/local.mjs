import { getPlatformProxy } from 'wrangler';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../api/src/app.ts';
import { issuer } from './fixture.mjs';
import { guide } from './guide.mjs';
import { intakeHost } from '../hermes/intake.mjs';

export async function localWorker(publicDer='') {
  const auth = issuer();
  const proxy = await getPlatformProxy({ persist: false,
    configPath: fileURLToPath(new URL('../api/wrangler.jsonc', import.meta.url)) });
  const { DB, IMAGES } = /** @type {{DB:D1Database,IMAGES:R2Bucket}} */ (proxy.env);
  for (const file of ['0000_init', '0001_private','0002_journal']) {
    const sql = readFileSync(new URL(`../api/migrations/${file}.sql`, import.meta.url), 'utf8');
    for (const statement of sql.split(/;(?!\s*END;)/).filter(s => s.trim())) await DB.prepare(statement).run();
  }
  const pixel = Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA', 'base64');
  for (const [id, owner] of [['photo', auth.config.ACCESS_OWNER], ['foreign', 'other'],['unit',auth.config.ACCESS_OWNER]]) {
    const unit = id==='unit';
    await DB.prepare('INSERT INTO miniatures VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, unit?'Guardia del río':'Ficticia local', 'Demo', 'en_curso', 'Azul', '#0000ff',unit?1:2).run();
    await DB.prepare('INSERT INTO ownership VALUES (?, ?)').bind(id, owner).run();
    await DB.prepare('UPDATE journals SET guide=? WHERE miniature_id=?').bind(JSON.stringify(guide(id,unit)),id).run();
    for(const [key,album] of [[id,'reference'],[id+'-detail','detail']]) {
      await DB.prepare('INSERT INTO photos(id,miniature_id,album) VALUES (?, ?, ?)').bind(key,id,album).run();
      const image = id==='foreign' ? pixel : readFileSync(new URL(`./${key}.webp`,import.meta.url));
      await IMAGES.put(`private/${key}.webp`, image, { httpMetadata: { contentType: 'image/webp' } });
    }
  }
  // Migración incremental sobre el esquema DEV ya poblado.
  await DB.prepare(readFileSync(new URL('../api/migrations/0003_reviews.sql',import.meta.url),'utf8')).run();
  const app = createApp();
  return {
    DB, IMAGES,
    API: { fetch: request => app.fetch(request, { DB, IMAGES, ENVIRONMENT:'local', ...auth.config, PINTOR_PUBLIC_KEY:publicDer }) },
    issue: auth.issue, dispose: proxy.dispose,
    intake: intakeHost(DB, IMAGES, auth.config),
    newHost: () => intakeHost(DB, IMAGES, auth.config),
    decision: (revision,action,claims={}) => auth.issue({aud:[auth.config.DECISION_AUD],
      type:'decision',revision,action,...claims}),
  };
}
