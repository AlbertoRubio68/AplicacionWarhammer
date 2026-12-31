// El ID estable impide duplicar incluso si se pierde la respuesta de D1.
export async function save(db, images, owner, draft) {
  const {id,name,game,guide,frames} = draft;
  const json = JSON.stringify(guide);
  async function exists() {
    const row = await db.prepare(`SELECT name,game,guide,owner,p.id AS ref FROM miniatures m
      JOIN ownership o ON m.id=o.miniature_id JOIN journals j ON j.miniature_id=m.id
      JOIN photos p ON p.miniature_id=m.id WHERE m.id=? AND p.album='reference'`)
      .bind(id).first();
    if (!row) return false;
    if (row.owner!==owner || row.name!==name || row.game!==game || row.guide!==json || row.ref!==frames[0].id)
      throw Error('Operación ya utilizada');
    return true;
  }
  if (await exists()) return id;
  const now = Date.now();
  const paint = guide.zones[0].steps[0].parts[0];
  const batch = [
    db.prepare(`INSERT INTO miniatures(id,name,game,status,tone,color,created_at)
      VALUES(?,?,?,'en_curso',?,?,?)`).bind(id,name,game,paint.name,paint.color ?? '',now),
    db.prepare('INSERT INTO ownership VALUES (?,?)').bind(id,owner),
    db.prepare('UPDATE journals SET guide=? WHERE miniature_id=?').bind(json,id),
  ];
  for (const frame of frames) {
    await images.put(`private/${frame.id}.webp`,frame.data,{httpMetadata:{contentType:'image/webp'}});
    batch.push(db.prepare('INSERT INTO photos(id,miniature_id,album,added) VALUES(?,?,?,?)')
      .bind(frame.id,id,frame.album,now));
  }
  try { await db.batch(batch); }
  catch (error) { if (!await exists()) throw error; }
  return id;
}
