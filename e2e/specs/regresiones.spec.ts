import { test, expect } from '@playwright/test';
import { abrirPagina, nuevoEspacio, vigilar } from './ayuda';

let errores: string[] = [];
test.beforeEach(({ page }) => { errores = vigilar(page); });
test.afterEach(() => { expect(errores, 'errores de consola').toEqual([]); });

test('BUG-008 en móvil, una base de datos no ensancha la página @solomovil', async ({ page }) => {
  await nuevoEspacio(page);
  await abrirPagina(page, 'Tareas de la web');
  const anchos = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, vista: document.documentElement.clientWidth }));
  expect(anchos.doc).toBeLessThanOrEqual(anchos.vista);
});

test('BUG-008 el calendario no ensancha la página @solomovil', async ({ page }) => {
  const esp = await nuevoEspacio(page);
  await page.goto(`/#/w/${esp}/calendario`);
  await page.setViewportSize({ width: 700, height: 900 }); // rejilla visible
  await page.reload();
  const anchos = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, vista: document.documentElement.clientWidth }));
  expect(anchos.doc).toBeLessThanOrEqual(anchos.vista);
});
