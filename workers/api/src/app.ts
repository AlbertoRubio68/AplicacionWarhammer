import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { simpleWebP, photoId } from './photo.ts';
import { verifyWithJwks } from 'hono/jwt';
import { createHealthWorker } from '../../health.mjs';
import type { Env } from './env';
import { inbox, review } from './review.mjs';

export function createApp() {
  const app = new Hono<{ Bindings: Env; Variables: { owner: string; expires: number } }>();
  app.onError(() => new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } }));
  const health = createHealthWorker(['local']);
  app.all('/health', (c) => health.fetch(c.req.raw, c.env));
  app.use('*', async (c, next) => {
    c.header('Cache-Control', 'private, no-store');
    c.header('Cross-Origin-Resource-Policy', 'same-origin');
    c.header('X-Content-Type-Options', 'nosniff');
    const jwt = c.req.header('Cf-Access-Jwt-Assertion');
    const { ACCESS_ISSUER: iss, ACCESS_AUD: aud, ACCESS_OWNER: owner, ACCESS_JWKS } = c.env;
    if (!jwt || !iss || !aud || !owner || !ACCESS_JWKS) return c.body(null, 401);
    try {
      const claims = await verifyWithJwks(jwt, {
        keys: JSON.parse(ACCESS_JWKS).keys,
        allowedAlgorithms: ['RS256'], verification: { iss, aud },
      });
      if (claims.type !== 'app' || typeof claims.exp !== 'number' ||
          typeof claims.sub !== 'string' || !claims.sub) return c.body(null, 401);
      if (claims.sub !== owner) return c.body(null, 403);
      c.set('owner', claims.sub);
      c.set('expires', claims.exp);
    } catch {
      return c.body(null, 401);
    }
    if (!['GET', 'HEAD'].includes(c.req.method)) {
      if (!['PATCH','POST','DELETE'].includes(c.req.method)) return c.body(null,405);
      if (c.req.header('X-Codex') !== '1') return c.body(null,403);
    }
    await next();
  });
  app.get('/api/session', (c) => c.json({ expires: c.get('expires') }));
  app.get('/api/inbox',inbox);
  app.post('/api/review',bodyLimit({maxSize:5*1024*1024+1024,onError:c=>c.body(null,413)}),review);
  app.get('/api/miniatures', async (c) => {
    const rows = await c.env.DB.prepare(`
      SELECT m.id, m.name, m.game, m.status, m.tone, m.color, m.created_at,
        j.guide, j.cover AS manual, j.marks,
        (SELECT json_group_array(json_object('id',id,'album',album,'added',added)) FROM
          (SELECT id,album,added FROM photos WHERE miniature_id=m.id ORDER BY added,rowid)) AS photos
      FROM miniatures m JOIN ownership o ON m.id = o.miniature_id
      JOIN journals j ON j.miniature_id=m.id
      WHERE o.owner = ? ORDER BY m.created_at DESC, m.rowid DESC
    `).bind(c.get('owner')).all<{status:string; guide:string; marks:string; photos:string; manual:string|null}>();
    return c.json(rows.results.map(row => {
      const photos: {id:string;album:string}[] = JSON.parse(row.photos);
      const reference = photos.find(p=>p.album==='reference')?.id;
      const firstFinal = row.status==='terminado' ? photos.find(p=>p.album==='final')?.id : undefined;
      const cover = row.manual ?? firstFinal ??
        photos.filter(p=>p.album==='progress').at(-1)?.id ?? reference;
      return {...row, guide:JSON.parse(row.guide),marks:JSON.parse(row.marks),photos,reference,cover};
    }));
  });
  app.use('/api/miniatures/:id/*', async (c,next)=>{
    const owned = await c.env.DB.prepare('SELECT 1 FROM ownership WHERE miniature_id=? AND owner=?')
      .bind(c.req.param('id'),c.get('owner')).first();
    if (!owned) return c.body(null,404);
    await next();
  });
  app.patch('/api/miniatures/:id/:field/:value',async c=>{
    const {id,field,value}=c.req.param();
    const db=c.env.DB;
    if(field==='status' && ['terminado','en_curso'].includes(value)) {
      await db.prepare('UPDATE miniatures SET status=? WHERE id=?').bind(value,id).run();
    } else if(field==='cover') {
      if(value!=='auto' && !await db.prepare("SELECT 1 FROM photos WHERE miniature_id=? AND id=? AND album!='detail'").bind(id,value).first()) return c.body(null,404);
      await db.prepare('UPDATE journals SET cover=? WHERE miniature_id=?').bind(value==='auto'?null:value,id).run();
    } else if(field==='mark' && /^\d{1,4}-\d{1,4}-[01]$/.test(value)) {
      const [zone,step,on]=value.split('-');
      const result=await db.prepare(`UPDATE journals SET marks=json_set(marks,?,?)
        WHERE miniature_id=? AND json_type(guide,?)='object'`)
        .bind(`$."${zone}-${step}"`,Number(on),id,`$.zones[${zone}].steps[${step}]`).run();
      if (!result.meta.changes) return c.body(null,404);
    } else return c.body(null,400);
    return c.body(null,204);
  });
  app.post('/api/miniatures/:id/:album',bodyLimit({maxSize:12*1024*1024,onError:c=>c.body(null,413)}),async c=>{
    const {id,album}=c.req.param();
    if(!['progress','final'].includes(album)) return c.body(null,400);
    if(c.req.header('Content-Type')!=='image/webp') return c.body(null,415);
    const data=await c.req.arrayBuffer();
    if(!simpleWebP(data)) return c.body(null,415);
    const key=await photoId(id,album,data);
    // Repetir una entrega no cambia la fecha ni la posición de la foto.
    await c.env.IMAGES.put(`private/${key}.webp`,data,{httpMetadata:{contentType:'image/webp'}});
    await c.env.DB.prepare(`INSERT INTO photos(id,miniature_id,album,added) VALUES(?,?,?,?)
      ON CONFLICT(id) DO NOTHING`).bind(key,id,album,Date.now()).run();
    return c.json({id:key});
  });
  app.delete('/api/miniatures/:id/photos/:key',async c=>{
    const {id,key}=c.req.param();
    const allowed=await c.env.DB.prepare(`SELECT 1 FROM photos WHERE miniature_id=? AND id=?
        AND album IN ('progress','final')`).bind(id,key).first();
    if(!allowed) return c.body(null,404);
    await c.env.IMAGES.delete(`private/${key}.webp`);
    await c.env.DB.prepare('DELETE FROM photos WHERE miniature_id=? AND id=?').bind(id,key).run();
    return c.body(null,204);
  });
  app.get('/api/images/:id', async (c) => {
    const id = c.req.param('id');
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return c.body(null, 404);
    const allowed = await c.env.DB.prepare(`
      SELECT p.id FROM photos p JOIN ownership o ON p.miniature_id = o.miniature_id
      WHERE p.id = ? AND o.owner = ?
    `).bind(id, c.get('owner')).first();
    if (!allowed) return c.body(null, 404);
    const image = await c.env.IMAGES.get(`private/${id}.webp`);
    if (!image || image.httpMetadata?.contentType !== 'image/webp') return c.body(null, 404);
    c.header('Content-Type', 'image/webp');
    return c.body(image.body);
  });
  return app;
}
