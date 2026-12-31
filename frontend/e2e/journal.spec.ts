import { test, expect } from '@playwright/test';

test('una unidad, receta sincronizada y reconsulta tras terminar', async ({page}) => {
  await page.request.get('/fixture/owner');
  await page.goto('/');
  await expect(page.locator('a.card .title')).toHaveText(['Ficticia local','Guardia del río']);
  await page.locator('a.card').last().click();
  await expect(page.getByText(/Excepción: capitana/)).toBeVisible();
  await expect(page.locator('.step').first()).toContainText('2 gotas');
  await expect(page.locator('.step').first()).toContainText('+');
  await page.getByRole('button',{name:/^Escudos/}).click();
  await expect(page.getByText(/Sin detalle/)).toHaveCount(0);
  await expect(page.locator('.step').first()).toContainText('Sin mezclar');
  await page.getByRole('checkbox').first().check();
  await page.getByRole('button',{name:'Marcar como terminada'}).click();
  await expect(page.getByText('Reabrir ficha')).toBeEnabled();
  await page.reload();
  await expect(page.getByText('Reabrir ficha')).toBeVisible();
  await expect(page.getByRole('button',{name:/^Escudos/})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('checkbox').first()).toBeChecked();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
