// replica-deploy: páginas públicas (presentación y privacidad) accesibles, enlazadas y sin peticiones a terceros
import { test, expect } from '@playwright/test';
import { axe, nuevoEspacio, vigilar } from './ayuda';

let errores: string[] = [];
test.beforeEach(({ page }) => { errores = vigilar(page); });
test.afterEach(() => { expect(errores, 'errores de consola').toEqual([]); });

test('D-H1 privacidad: se llega desde Ajustes y la presentación, sin violaciones ni terceros @movil', async ({ page }, info) => {
  const ajenas: string[] = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (u.hostname !== 'localhost' && u.hostname !== '127.0.0.1') ajenas.push(r.url()); });
  const esp = await nuevoEspacio(page, 'P', false);
  await page.goto(`/#/w/${esp}/ajustes`);
  await page.getByRole('link', { name: 'Privacidad y condiciones' }).click();
  await expect(page.getByRole('heading', { name: 'Privacidad y condiciones', level: 1 })).toBeVisible();
  expect(await axe(page, info, 'privacidad')).toEqual([]);
  await page.goto('/presentacion.html');
  await page.getByRole('link', { name: 'Privacidad y condiciones' }).click();
  await expect(page).toHaveURL(/privacidad\.html$/);
  expect(ajenas).toEqual([]);
});
