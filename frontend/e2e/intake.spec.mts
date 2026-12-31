import { test, expect } from '@playwright/test';
import { localWorker } from '../../workers/test/local.mjs';
import { proposal, sample } from '../../workers/test/proposal.mjs';

for (const known of [true,false]) {
test(`unidad aprobada ${known?'con':'sin'} identificación: alta única, referencia y encuadre`, async ({page})=>{
  const env = await localWorker();
  try {
    const facts = {...sample(),count:3};
    if (!known) facts.name = facts.game = '';
    const {agent,preview,decide} = env.intake(facts);
    const recipe = proposal();
    recipe.exceptions = ['Excepción: estandarte claro.'];
    const {revision} = await agent.propose(recipe);
    expect(preview(revision).name).toBe(facts.name);
    const headers = {'Cf-Access-Jwt-Assertion':await env.issue()};
    // Estado efímero independiente, sin introducir rutas de alta en el servidor web.
    await page.context().route('**/api/**',async route=>{
      const res = await env.API.fetch(new Request(route.request().url(),{headers}));
      await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
    });
    await page.request.get('/fixture/owner');
    await page.goto('/');
    await expect(page.locator('a.card')).toHaveCount(2);
    const proof=await env.decision(revision,'APROBAR');
    await decide(revision,'APROBAR',proof);
    await decide(revision,'APROBAR',proof);
    await page.reload();
    const title = facts.name || 'Sin nombre';
    const card = page.locator('a.card').filter({hasText:title});
    await expect(card).toHaveCount(1);
    await card.click();
    await expect(page.locator('h1')).toHaveText(title);
    await expect(page.getByText(known?'Demo · Unidad de 3':'Unidad de 3',{exact:true})).toBeVisible();
    await expect(page.getByText(/no acredita uso real/)).toBeVisible();
    const records = await page.evaluate(async()=> (await fetch('/api/miniatures')).json());
    const zone = records.find(m=>m.name===facts.name).guide.zones[0];
    await expect(page.locator('.intro')).toContainText('aproximación');
    expect(zone.detail).toBeTruthy();
    await expect(page.locator('.sheet img')).toHaveCount(0);
    await expect(page.locator('.sheet')).not.toContainText(/aproximación/);
    await expect(page.locator('.step').last()).toContainText('2 gotas de Azul río');
    await expect(page.getByRole('checkbox').first()).not.toBeChecked();
    await expect.poll(()=>page.getByAltText('Referencia',{exact:true}).first().evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
    expect(await page.evaluate(async id=>{
      const img = new Image(); img.src='/api/images/'+id; await img.decode(); return img.naturalWidth;
    },zone.detail)).toBeGreaterThan(0);
  } finally { await env.dispose(); }
});
}
