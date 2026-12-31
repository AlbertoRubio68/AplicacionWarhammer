import { test,expect } from '@playwright/test';

test('imágenes orientadas, privadas, sin duplicados y portada estable',async({page})=>{
  const api=page.request;
  await api.get('/fixture/owner');
  const headers={Origin:'http://127.0.0.1:4173','X-Codex':'1','Content-Type':'image/webp'};
  const base='/api/miniatures/unit/';
  // La vista previa comparte la unidad con journal.spec.ts, que la termina.
  expect((await api.patch(base+'status/en_curso',{headers})).ok()).toBe(true);
  await page.goto('/miniatura/unit');
  const list=async()=>{
    const data=await (await api.get('/api/miniatures')).json();
    expect(data.map((m:any)=>m.id)).toEqual(['photo','unit']);
    return data[1];
  };
  expect((await list()).cover).toBe('unit');
  expect((await api.patch(base+'cover/photo',{headers})).status()).toBe(404);
  expect((await api.patch('/api/miniatures/foreign/status/terminado',{headers})).status()).toBe(404);
  expect((await api.post(base+'progress',{headers,data:Buffer.from('gps')})).status()).toBe(415);
  const jpeg=async(width:number)=>{
    const url=await page.evaluate(w=>{
      const c=document.createElement('canvas');c.width=w;c.height=100;
      return c.toDataURL('image/jpeg');
    },width);
    const b=Buffer.from(url.split(',')[1],'base64');
    const exif=Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000','hex');
    return {name:'original.jpg',mimeType:'image/jpeg',buffer:Buffer.concat([b.subarray(0,2),exif,Buffer.from('fffe0005475053','hex'),b.subarray(2)])};
  };
  const files=[await jpeg(200),await jpeg(3200)];
  const progress=page.locator('#progress');
  const thumbs=page.locator('.strip img');
  await page.route('**/api/miniatures/unit/progress',async route=>{
    expect((await route.fetch()).ok()).toBe(true);
    await route.abort(); // se perdió la respuesta después de la escritura
  },{times:1});
  await progress.setInputFiles(files);
  await expect(thumbs).toHaveCount(1);
  await page.getByText('Reintentar',{exact:true}).click();
  await expect(thumbs).toHaveCount(2);
  await expect.poll(()=>thumbs.evaluateAll(imgs=>imgs.map(i=>[(i as HTMLImageElement).naturalWidth,(i as HTMLImageElement).naturalHeight]))).toEqual([[100,200],[80,2560]]);
  const first=await thumbs.first().getAttribute('src');
  const bytes=await (await api.get(first!)).body();
  expect(bytes.toString('ascii',8,16)).toBe('WEBPVP8 ');
  expect(bytes.toString('latin1')).not.toMatch(/GPS|EXIF|XMP |ICCP/);
  const latest=(await thumbs.last().getAttribute('src'))!.split('/').pop();
  expect((await list()).cover).toBe(latest);
  expect((await api.post(base+'progress',{headers,data:bytes})).ok()).toBeTruthy();
  expect((await list()).photos.filter((p:any)=>p.album==='progress')).toHaveLength(2);
  await page.locator('#final').setInputFiles(files);
  await expect(thumbs).toHaveCount(4);
  const final=(await thumbs.nth(2).getAttribute('src'))!.split('/').pop();
  const changeStatus=async(status:string)=>{
    expect((await api.patch(base+'status/'+status,{headers})).ok()).toBe(true);
    return list();
  };
  expect(await list()).toMatchObject({status:'en_curso',cover:latest});
  expect(await changeStatus('terminado')).toMatchObject({status:'terminado',cover:final});
  expect(await changeStatus('en_curso')).toMatchObject({status:'en_curso',cover:latest});
  await thumbs.first().click();
  const frame=page.locator('.frame');
  await frame.dispatchEvent('touchstart',{touches:[{identifier:1,clientX:260}]});
  await frame.dispatchEvent('touchend',{changedTouches:[{identifier:1,clientX:60}]});
  await expect(page.locator('dialog img')).toHaveAttribute('src',(await thumbs.nth(1).getAttribute('src'))!);
  await page.getByText('Anterior',{exact:true}).click();
  await page.getByText('Ampliar',{exact:true}).click();
  await expect(page.locator('dialog img')).toHaveClass(/zoom/);
  await page.getByText('Usar como portada').click();
  await expect.poll(async()=> (await list()).cover).toBe(first!.split('/').pop());
  expect((await changeStatus('terminado')).cover).toBe(first!.split('/').pop());
  await page.reload();
  await thumbs.first().click();
  page.once('dialog',d=>d.dismiss());
  await page.getByText('Eliminar foto').click();
  await expect(thumbs).toHaveCount(4);
  page.once('dialog',d=>d.accept());
  await page.getByText('Eliminar foto').click();
  await expect(thumbs).toHaveCount(3);
  expect((await api.get(first!)).status()).toBe(404);
  expect((await list()).cover).toBe(final);
  expect((await changeStatus('en_curso')).cover).toBe(latest);
});
