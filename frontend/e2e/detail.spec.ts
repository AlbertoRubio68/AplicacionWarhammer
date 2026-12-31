import { test,expect } from '@playwright/test';

// La intercepción debe ocurrir en la página, no en el service worker.
test.use({serviceWorkers:'block'});
test('el detalle se conserva en datos sin solicitarlo ni mostrar paleta en la receta',async({page})=>{
  await page.setViewportSize({width:1440,height:844});
  await page.request.get('/fixture/owner');
  const records = await (await page.request.get('/api/miniatures')).json();
  expect(records.find(m=>m.id==='photo').guide.zones[0].detail).toBe('photo-detail');
  const images:string[]=[];
  page.on('request',req=>images.push(req.url()));
  await page.goto('/miniatura/photo');
  await expect(page.locator('.step')).toHaveCount(3);
  await expect(page.locator('.sheet img,.sheet h3,.sheet .palette')).toHaveCount(0);
  await expect(page.locator('.sheet')).not.toContainText(/Sin detalle|Coincidencia|Paleta|Cada fila/);
  expect(images.some(url=>url.endsWith('/photo-detail'))).toBe(false);
  await page.getByRole('button',{name:'Ampliar referencia'}).click();
  await expect(page.locator('dialog img')).toHaveAttribute('src','/api/images/photo');
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).not.toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
