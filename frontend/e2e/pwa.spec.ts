import { expect, test } from '@playwright/test';

test('Chromium instala la PWA pero sin red solo abre la pantalla bloqueada', async ({ page, context }) => {
  await context.request.get('/fixture/owner');
  await page.goto('/');
  const title = page.getByRole('heading', { name: 'Mi Códice' });
  await expect(title).toBeVisible();
  const cdp = await context.newCDPSession(page);
  const manifest = await cdp.send('Page.getAppManifest');
  expect(manifest.errors).toEqual([]);
  expect(JSON.parse(manifest.data!)).toMatchObject({ display: 'standalone', short_name: 'Codex Artificis' });
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await page.locator('a.card').first().click();
  await expect(page).toHaveURL(/\/miniatura\//);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Acceso privado')).toBeVisible();
  await expect(page.locator('main h1')).toHaveCount(0);
});

test('Salir bloquea otras pestañas y no deja datos en la PWA', async ({ page, context }) => {
  await context.request.get('/fixture/owner');
  await page.goto('/');
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const second = await context.newPage();
  await second.goto('/');
  await expect(second.locator('a.card').first()).toBeVisible();
  await page.evaluate(async () => {
    const data = await (await fetch('/api/miniatures')).json();
    if (data[0].name !== 'Ficticia local') throw Error('D1');
    const img = new Image();
    img.src = '/api/images/photo';
    await img.decode();
  });
  await page.getByRole('button', { name: 'Salir' }).click({ timeout: 3000 });
  await page.waitForURL(/cdn-cgi\/access\/logout/);
  await expect(second.locator('a.card')).toHaveCount(0);
  expect((await context.request.get('/api/images/photo')).status()).toBe(401);
  await context.setOffline(true);
  await second.reload();
  await expect(second.getByText('Acceso privado')).toBeVisible();
  expect(await second.evaluate(async () => {
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) {
        if (new URL(req.url).pathname.startsWith('/api/')) return true;
        const res = await cache.match(req);
        if (res?.headers.get('content-type') === 'image/webp' || (await res?.text())?.includes('Ficticia local')) return true;
      }
    }
    return false;
  })).toBe(false);
});
