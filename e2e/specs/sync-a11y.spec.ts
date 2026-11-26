import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { crearGitHubFalso } from '../../src/sync/fakeGithub';
import { abrirPagina, axe, nuevoEspacio, vigilar } from './ayuda';

let errores: string[] = [];
test.beforeEach(({ page }) => { errores = vigilar(page); });
test.afterEach(() => { expect(errores, 'errores de consola').toEqual([]); });

async function githubFalso(ctx: BrowserContext, datos: ReturnType<typeof crearGitHubFalso>, pub = crearGitHubFalso({ publico: true })) {
  await ctx.route('https://api.github.com/**', async (route) => {
    const req = route.request();
    const fake = req.url().includes('/notas-publicadas') ? pub : datos;
    const r = await fake.fetch(req.url(), { method: req.method(), headers: await req.allHeaders(), body: req.postData() ?? undefined });
    await route.fulfill({ status: r.status, body: await r.text(), headers: { 'content-type': 'application/json' } });
  });
  return pub;
}
async function conectar(page: Page, token = 'token-bueno') {
  await page.getByLabel('Repositorio de datos (privado)').fill('julian/notas-datos'); await page.keyboard.press('Tab');
  const pub = page.getByLabel('Repositorio para publicar (público)');
  if (!(await pub.isVisible())) await page.getByText(/^Opcional: publicar páginas|^Cambiar repositorio/).click();
  await pub.fill('julian/notas-publicadas'); await page.keyboard.press('Tab');
  await page.getByLabel(/Token/).fill(token);
  await page.getByRole('button', { name: /Conectar|Probar y sincronizar/ }).click();
}

test.describe('Sincronización y publicación (GitHub simulado)', () => {
  test('SYNC-N1 token malo: mensaje claro', async ({ page, context }) => {
    await githubFalso(context, crearGitHubFalso());
    const esp = await nuevoEspacio(page);
    await page.goto(`/#/w/${esp}/ajustes`);
    await conectar(page, 'malo');
    await expect(page.getByRole('alert').filter({ hasText: 'GitHub no acepta el token' })).toBeVisible();
  });

  test('SYNC-E1 sin conexión: se avisa y al volver se sube', async ({ page, context }) => {
    const datos = crearGitHubFalso();
    await githubFalso(context, datos);
    const esp = await nuevoEspacio(page);
    await page.goto(`/#/w/${esp}/ajustes`);
    await conectar(page);
    await expect(page.getByRole('status').filter({ hasText: 'Conectado' })).toBeVisible();
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    await page.evaluate(() => dispatchEvent(new Event('offline')));
    await abrirPagina(page, 'Lecturas');
    await page.locator('.editor-notas [contenteditable="true"]').first().click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type(' sin red');
    await expect(page.getByRole('button', { name: /Sin conexión/ }).first()).toBeVisible({ timeout: 10_000 });
    await context.setOffline(false);
    await page.evaluate(() => dispatchEvent(new Event('online')));
    await expect.poll(() => [...datos.archivos()].find(([p]) => p.endsWith('/Lecturas.md'))?.[1] ?? '', { timeout: 15_000 }).toContain('sin red');
  });

  test('F12-H1 publicar con subpáginas y retirar', async ({ page, context }) => {
    const pub = await githubFalso(context, crearGitHubFalso());
    const esp = await nuevoEspacio(page);
    await page.goto(`/#/w/${esp}/ajustes`);
    await conectar(page);
    await expect(page.getByRole('status').filter({ hasText: 'Conectado' })).toBeVisible();
    await abrirPagina(page, 'Proyectos');
    await page.getByRole('button', { name: 'Compartir' }).click();
    await page.getByLabel('Incluir subpáginas').click();
    await page.getByRole('switch').click();
    await expect(page.getByLabel('Enlace público')).toHaveValue(/^https:\/\/julian\.github\.io\/notas-publicadas\/p\/proyectos-/);
    expect([...pub.archivos().keys()].filter((p) => p.startsWith('p/')).length).toBeGreaterThan(3);
    await page.getByRole('switch').click();
    await expect.poll(() => [...pub.archivos().keys()].filter((p) => p.startsWith('p/')).length).toBe(0);
  });
});

test.describe('Sin conexión (service worker)', () => {
  test('OFF-E1 la app arranca sin red tras recargar y se puede editar (BUG-003)', async ({ page, context }) => {
    await nuevoEspacio(page);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15_000 });
    await context.setOffline(true);
    await page.reload();
    await abrirPagina(page, 'Lecturas');
    await page.locator('.editor-notas [contenteditable="true"]').first().click();
    await page.keyboard.press('Control+End');
    await page.keyboard.type(' offline');
    await expect(page.locator('.editor-notas')).toContainText('offline');
  });
});

test.describe('Accesibilidad (axe, WCAG 2.1 AA) en cada pantalla', () => {
  test('A11Y pantallas principales', async ({ page }, info) => {
    test.setTimeout(120_000); // 13 escaneos axe seguidos; con otros tests en paralelo pasa de 45 s
    const resultados: Record<string, unknown> = {};
    await page.goto('/');
    resultados.S01 = await axe(page, info, 'S01');
    const esp = await nuevoEspacio(page);
    resultados.S02 = await axe(page, info, 'S02-inicio');
    await abrirPagina(page, 'Web personal');
    await page.waitForTimeout(800);
    resultados.S04 = await axe(page, info, 'S04-pagina-con-base');
    await page.getByRole('button', { name: 'Panel de enlaces' }).click();
    resultados.S07 = await axe(page, info, 'S07');
    await abrirPagina(page, 'Tareas de la web');
    resultados.S11 = await axe(page, info, 'S11');
    await page.getByRole('tab', { name: 'Tablero' }).click();
    resultados.S12 = await axe(page, info, 'S12');
    for (const [k, r] of [['S17', 'calendario'], ['S19', 'plantillas'], ['S22', 'etiquetas'], ['S23', 'papelera'], ['S24', 'ajustes']]) {
      await page.goto(`/#/w/${esp}/${r}`); await page.waitForTimeout(400);
      resultados[k] = await axe(page, info, k);
    }
    await page.keyboard.press('Control+k');
    resultados.S09 = await axe(page, info, 'S09');
    const fs = await import('node:fs');
    fs.writeFileSync('e2e/axe-resultados.json', JSON.stringify(resultados, null, 2));
    const graves = Object.entries(resultados).flatMap(([k, v]) => (v as { id: string; impacto: string }[]).filter((x) => x.impacto === 'critical' || x.impacto === 'serious').map((x) => `${k}:${x.id}`));
    expect(graves, 'violaciones graves o críticas').toEqual([]);
  });
});
