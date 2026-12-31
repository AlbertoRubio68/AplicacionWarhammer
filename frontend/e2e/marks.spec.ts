import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

for (const width of [390, 1440]) {
  for (const complete of [true, false]) {
    const side = complete ? 'siguiente' : 'anterior';
    test(`foco al deshabilitar Zona ${side} tras guardar (${width}px)`, async ({page, baseURL}) => {
      await page.setViewportSize({width, height: 844});
      await page.request.get('/fixture/owner');
      const path = '/api/miniatures/photo/mark/';
      for (const key of ['0-0-1', '0-1-1', complete ? '0-2-0' : '0-2-1', '1-0-0']) {
        await expect(await page.request.patch(path + key, {
          headers: {Origin: baseURL!, 'X-Codex': '1'},
        })).toBeOK();
      }
      await page.goto('/miniatura/photo');
      const capas = page.getByRole('button', {name: /^Capas,/});
      await capas.click();
      const arrow = page.getByLabel('Zona ' + side);
      const gate = Promise.withResolvers<void>();
      const url = path + (complete ? '0-2-1' : '0-2-0');
      await page.route(url, async route => { await gate.promise; await route.continue(); });
      const pending = page.waitForRequest(url);
      const tick = page.getByRole('checkbox', {name: /^Capas, paso 3,/});
      await tick.click();
      await pending;
      for (let i = 0; i < (complete ? 3 : 5); i++) await page.keyboard.press('Shift+Tab');
      await expect(arrow).toBeFocused();
      const y = await page.evaluate(() => scrollY);
      gate.resolve();
      await expect(arrow).toBeDisabled();
      await expect(capas).toHaveAttribute('aria-pressed', 'true');
      await expect(tick).toBeChecked({checked: complete});
      await expect(capas).toBeFocused({timeout: 1500});
      expect(await page.evaluate(() => scrollY)).toBe(y);
      if (process.env.MOV_CAPTURAS) await page.screenshot({path: `${process.env.MOV_CAPTURAS}/foco-${side}-${width}.png`});
    });
  }

  test(`cambiar de zona durante el guardado no mueve la marca (${width}px)`, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    await page.request.get('/fixture/owner');
    const path = '/api/miniatures/photo/mark/0-0-';
    const reset = await page.request.patch(path + '0', {
      headers: {Origin: 'http://127.0.0.1:4173', 'X-Codex': '1'},
    });
    await expect(reset).toBeOK();
    await page.goto('/miniatura/photo');
    const capas = page.getByRole('checkbox', {name: 'Capas, paso 1, Sombras'});
    const escudos = page.getByRole('checkbox', {name: 'Escudos, paso 1, Sombras'});
    const open = (name: string) => page.getByRole('button', {name: new RegExp('^'+name)}).click();
    await open('Capas');
    await expect(capas).not.toBeChecked();

    // Retener el PATCH real hasta que Angular ya muestre la otra zona.
    const gate = Promise.withResolvers<void>();
    await page.route(path + '1', async route => {
      await gate.promise;
      await route.continue();
    });
    const pending = page.waitForRequest(path + '1');
    await capas.click();
    await pending;
    await open('Escudos');
    await expect(escudos).toBeDisabled();
    await expect(escudos).not.toBeChecked();
    gate.resolve();
    await expect(escudos).toBeEnabled();
    await expect(escudos).not.toBeChecked();
    await open('Capas');
    await expect(capas).toBeChecked();
    await page.reload();
    await expect(capas).toBeChecked();
    await open('Escudos');
    await expect(escudos).not.toBeChecked();
  });
}
