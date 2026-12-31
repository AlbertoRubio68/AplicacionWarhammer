import { test, expect, type Page } from '@playwright/test';
import type { Miniature } from '../src/app/core/codex.model';

test.use({ serviceWorkers:'block', hasTouch:true });

test('referencia primero y recorrido por teclado',async({page})=>{
  await fixture(page);
  await page.goto('/miniatura/photo');
  const ref=page.getByRole('button',{name:'Ampliar referencia'});
  await expect(ref).toHaveCSS('width','374px');
  await ref.press('Enter');
  await page.getByRole('button',{name:'Ampliar',exact:true}).click();
  await page.keyboard.press('Escape');
  await expect(ref).toBeFocused();
  const first=page.getByRole('button',{name:/^Capa.*pendiente/});
  const last=page.getByRole('button',{name:/^Metal.*completa/});
  await first.press('End');
  await expect(last).toBeFocused();
  await expect(first).toHaveAttribute('aria-pressed','true');
  await page.keyboard.press('Enter');
  await expect(last).toHaveAttribute('aria-pressed','true');
  await expect(page.getByLabel('Zona siguiente')).toBeDisabled();
  await page.getByLabel('Zona anterior').tap();
  await expect(page.getByRole('checkbox',{name:/Cuero/})).toBeVisible();
  await expect(page.getByRole('button',{name:/Fotos y estado/})).toHaveCount(0);
});

async function fixture(page:Page) {
  await page.request.get('/fixture/owner');
  const records:Miniature[] = await (await page.request.get('/api/miniatures')).json();
  const m = records.find(r=>r.id==='photo')!;
  const [base] = m.guide.zones;
  m.guide.zones = ['Capa','Metal','Cuero'].map((name,i)=>({...base,name,steps:base.steps.slice(0,i?1:2)}));
  m.marks={'0-0':1,'1-0':1};
  const writes:string[]=[];
  const state={m,writes,failRead:false,failWrite:false,wait:Promise.resolve()};
  await page.route('/api/miniatures',route=>state.failRead?route.fulfill({status:503}):route.fulfill({json:records}));
  await page.route('/api/miniatures/photo/mark/*',async route=>{
    const path=route.request().url().split('/').pop()!;
    writes.push(path);
    await state.wait;
    if(state.failWrite) return route.fulfill({status:503});
    m.marks[path.slice(0,-2)]=Number(path.at(-1));
    await route.fulfill({status:204});
  });
  return state;
}

test('orden confirmado, foco, desmarcado y respuesta tardía',async({page})=>{
  const state=await fixture(page);
  await page.goto('/miniatura/photo');
  const buttons=page.locator('nav[aria-label=Zonas] [aria-pressed]');
  const initial=[/^Capa · 1\/2/,/^Cuero · 0\/1/,/^Metal · ✓ 1\/1/];
  const done=[initial[1],/^Capa · ✓ 2\/2/,initial[2]];
  await expect(buttons).toHaveText(initial);
  const tick=page.getByRole('checkbox',{name:'Capa, paso 2, Base'});
  await tick.click();
  await expect(buttons).toHaveText(done);
  await expect(tick).toBeFocused();
  await expect(buttons.nth(1)).toHaveAttribute('aria-pressed','true');
  await tick.click();
  await expect(buttons).toHaveText(initial);
  const gate=Promise.withResolvers<void>(); state.wait=gate.promise;
  await tick.click();
  await expect(page.getByText('Guardando…')).toBeVisible();
  await expect(tick).toBeFocused();
  await page.keyboard.press('Space');
  await expect(tick).toBeChecked();
  await expect(buttons).toHaveText(initial);
  await buttons.nth(1).tap();
  await expect(page.getByRole('checkbox',{name:/Cuero/})).not.toBeChecked();
  gate.resolve();
  await expect(buttons).toHaveText(done);
  await expect(buttons.first()).toHaveAttribute('aria-pressed','true');
  await expect(buttons.first()).toBeFocused();
  await page.getByRole('checkbox').click();
  await expect(buttons).toHaveText([done[1],initial[2],/^Cuero · ✓ 1\/1/]);
  await page.reload();
  await expect(buttons.last()).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('checkbox')).toBeChecked();
  expect(state.writes).toEqual(['0-1-1','0-1-0','0-1-1','2-0-1']);
});

for(const failure of ['failRead','failWrite'] as const) test(`reconciliar ${failure} sin repetir PATCH`,async({page})=>{
  const state=await fixture(page);
  await page.goto('/miniatura/photo');
  const tick=page.getByRole('checkbox').nth(1);
  await expect(tick).toBeEnabled();
  state[failure]=true;
  await tick.click();
  await expect(page.getByRole('alert')).toContainText('No se pudo confirmar el cambio');
  await expect(tick).not.toBeChecked();
  state[failure]=false;
  await page.getByText('Volver a consultar').click();
  await expect(tick).toBeEnabled();
  await expect(tick).toBeChecked({checked:failure==='failRead'});
  await page.reload();
  await expect(tick).toBeChecked({checked:failure==='failRead'});
  expect(state.writes).toEqual(['0-1-1']);
});

test('sin marcas se puede terminar y reabrir, sin referencia ni receta no hay sustitutos',async({page})=>{
  const {m}=await fixture(page);
  m.marks={};delete m.reference;
  await page.route('/api/miniatures/photo/status/*',async route=>{
    m.status=route.request().url().endsWith('/terminado')?'terminado':'en_curso';
    await route.fulfill({status:204});
  });
  await page.goto('/miniatura/photo');
  await page.getByText('Marcar como terminada').click();
  await page.getByText('Reabrir ficha').click();
  await expect(page.getByText('Marcar como terminada')).toBeEnabled();
  await expect(page.locator('input:checked,.intro img')).toHaveCount(0);
  m.guide.zones=[];
  await page.reload();
  await expect(page.getByText('Sin receta disponible.')).toBeVisible();
  await expect(page.getByRole('navigation',{name:'Zonas'})).toHaveCount(0);
  await expect(page.locator('app-album section')).toHaveCount(2);
});

test('el fallo tardío de una marca no aparece en otra ficha',async({page})=>{
  const state=await fixture(page);
  const gate=Promise.withResolvers<void>(); state.wait=gate.promise; state.failWrite=true;
  await page.goto('/miniatura/unit');
  await page.locator('.back').click();
  await page.locator('a.card[href="/miniatura/photo"]').click();
  await page.getByRole('checkbox').nth(1).click();
  await expect(page.getByText('Guardando…')).toBeVisible();
  await page.evaluate(()=>history.go(-2));
  await expect(page).toHaveURL(/miniatura\/unit$/);
  const other=page.getByRole('checkbox').first();
  await expect(other).toBeDisabled();
  gate.resolve();
  await expect(other).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(other).not.toBeChecked();
});

test('deslizar no selecciona; zoom táctil al 200 %',async({page})=>{
  await fixture(page);
  await page.goto('/miniatura/photo');
  const track=page.locator('.track');
  await track.evaluate(el=>el.scrollIntoView({block:'center'}));
  const box=(await track.boundingBox())!;
  const cdp=await page.context().newCDPSession(page);
  for(let i=0;i<8;i++) await cdp.send('Input.dispatchTouchEvent',{
    type:i?'touchMove':'touchStart',touchPoints:[{x:box.x+box.width-20-i*22,y:box.y+24}]
  });
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await expect.poll(()=>track.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
  await expect(track.locator('button').first()).toHaveAttribute('aria-pressed','true');
  await cdp.send('Emulation.setPageScaleFactor',{pageScaleFactor:2});
  expect(await page.evaluate(()=>visualViewport!.scale)).toBe(2);
  await expect(page.locator('.formula').first()).toContainText('Taller A1');
});

test('medidas de referencia y receta con nombres largos',async({page},info)=>{
  const {m}=await fixture(page);
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  m.guide.zones.push({...m.guide.zones[0],name:'Bordes del estandarte y remates de la armadura'});
  let portrait=true;
  await page.route('/api/images/photo',route=>route.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="${portrait?400:800}" height="${portrait?560:400}"><rect x="-200" y="-100" width="800" height="600" fill="#183a40"/><circle cx="200" cy="196" r="158" fill="#d3ad65"/><path fill="#712237" stroke="#edeada" stroke-width="8" d="M80 90L200 55L320 90V210Q310 285 200 347Q90 285 80 210Z"/><path fill="#edeada" d="M200 100L216 182L280 200L216 218L200 300L184 218L120 200L184 182Z"/></svg>`}));
  await page.addInitScript(()=>sessionStorage.clear());
  for(const width of [320,390,600,601,768,1024,1440,844]){
    portrait=width===390||width===601||width===1024;
    await page.setViewportSize({width,height:width===844?390:844});
    await page.goto('/miniatura/photo');
    const img=page.locator('.intro img');
    await img.evaluate((el:HTMLImageElement)=>el.decode());
    await expect(img).toHaveCSS('object-fit','contain');
    const box=(await img.boundingBox())!;
    if(width<=600){
      expect(box.x).toBe(8);expect(box.width).toBe(width-16);
      expect(box.y+box.height).toBeLessThan((await page.locator('h1').boundingBox())!.y);
    }
    expect(box.height).toBeLessThanOrEqual(page.viewportSize()!.height*.85+1);
    const capture=async(name:string)=>{
      const path=process.env.MOV_CAPTURAS;
      if(path) await page.screenshot({path:`${path}/${name}-${width}.png`});
      else await page.screenshot({path:info.outputPath(`${name}-${width}.png`)});
    };
    await capture('referencia');
    const track=page.locator('.track');
    await track.evaluate(el=>el.scrollIntoView({block:'start'}));
    await page.evaluate(()=>window.scrollBy(0,-130));
    await capture('receta');
    await track.locator('button').first().press('End');
    const last=track.locator('button').last();
    await expect(last).toBeFocused();
    expect(await last.evaluate(el=>el.getBoundingClientRect().right<=el.parentElement!.getBoundingClientRect().right)).toBe(true);
    await page.keyboard.press('Space');
    await expect(last).toHaveAttribute('aria-pressed','true');
    await expect(page.locator('.formula').first()).toContainText('A1');
    expect(await page.evaluate(()=>[document.documentElement,document.querySelector('main')!].every(e=>e.scrollWidth<=e.clientWidth))).toBe(true);
  }
  expect(errors).toEqual([]);
});
