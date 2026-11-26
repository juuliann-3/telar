// F1: bases grandes. Umbrales holgados para que no fallen por ruido; los números reales se imprimen y se apuntan en build-log.md.
import { test, expect } from '@playwright/test';
import { nuevoEspacio, vigilar } from './ayuda';
import { medirFotogramas, sembrarBase, sembrarPaginas } from './rendimiento';

let errores: string[] = [];
test.beforeEach(({ page }) => { errores = vigilar(page); });
test.afterEach(() => { expect(errores, 'errores de consola').toEqual([]); });

test.describe('F1 bases con 2.000 registros', () => {
  test('F1-P1 abrir, desplazarse hasta el final y editar', async ({ page }, info) => {
    test.setTimeout(180_000);
    const esp = await nuevoEspacio(page);
    const id = await sembrarBase(page, esp, 2000);
    await page.reload();
    await expect(page.getByRole('heading', { name: /Recientes/ })).toBeVisible();
    // primera apertura (fría) y segunda (caliente)
    const tiempos: number[] = [];
    for (let i = 0; i < 2; i++) {
      await page.goto(`/#/w/${esp}`); await expect(page.getByRole('heading', { name: /Recientes/ })).toBeVisible();
      const t0 = Date.now();
      await page.goto(`/#/w/${esp}/p/${id}`);
      await page.getByRole('button', { name: 'Abrir Registro 1', exact: true }).waitFor();
      tiempos.push(Date.now() - t0);
    }
    const enDom = await page.locator('.base-view tbody tr').count();
    await expect(page.locator('.base-view tfoot')).toContainText('2000');
    // editar una celda visible
    const t1 = Date.now();
    await page.getByRole('row').filter({ has: page.getByRole('button', { name: 'Abrir Registro 3', exact: true }) }).getByRole('button', { name: /^Horas/ }).click();
    await page.keyboard.type('7'); await page.keyboard.press('Enter');
    await expect(page.getByRole('row').filter({ has: page.getByRole('button', { name: 'Abrir Registro 3', exact: true }) })).toContainText('7');
    const editar = Date.now() - t1;
    // desplazarse hasta el final
    const f = await medirFotogramas(page, async () => { await page.mouse.move(800, 500); for (let i = 0; i < 25; i++) { await page.mouse.wheel(0, 1200); await page.waitForTimeout(40); } });
    await page.locator('main#contenido').evaluate((m) => m.scrollTo(0, m.scrollHeight));
    await expect(page.getByRole('button', { name: 'Abrir Registro 2000', exact: true })).toBeVisible();
    const res = { abrirFrio: tiempos[0], abrirCaliente: tiempos[1], filasEnDom: enDom, editarCelda: editar, scrollP95: f.p95, scrollPeor: f.peor };
    console.log('F1', JSON.stringify(res));
    await info.attach('f1-medidas', { body: JSON.stringify(res, null, 2), contentType: 'application/json' });
    expect(enDom).toBeLessThan(100);
    expect(tiempos[1]).toBeLessThan(1000);
    expect(f.p95).toBeLessThan(60);
    // el tablero no dibuja 2.000 tarjetas
    await page.getByRole('tab', { name: 'Tablero' }).click();
    await expect(page.getByRole('button', { name: /Mostrar 60 más/ }).first()).toBeVisible();
    expect(await page.locator('.base-view section button[draggable="true"]').count()).toBeLessThanOrEqual(180);
  });
});

test.describe('F2 arranque en móvil con 1.000 páginas (CPU 4× más lenta)', () => {
  test('F2-P1 captura, inicio y abrir página: tiempo hasta poder escribir @solomovil', async ({ page, context }, info) => {
    test.setTimeout(180_000);
    const esp = await nuevoEspacio(page);
    await sembrarPaginas(page, esp, 1000);
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    type Cond = 'captura' | 'inicio' | 'editor';
    const listo = (c: Cond) => page.waitForFunction((c) => {
      const ok = c === 'captura' ? document.activeElement?.id === 'captura'
        : c === 'inicio' ? [...document.querySelectorAll('h2')].some((h) => /Recientes/.test(h.textContent ?? ''))
        : !!document.querySelector('.editor-notas [contenteditable="true"]');
      return ok && performance.now();
    }, c, { polling: 16 }).then(async (h) => Math.round((await h.jsonValue()) as number));
    const medir = async (url: string, c: Cond) => { await page.goto('about:blank'); await page.goto(url); return listo(c); };
    const r: Record<string, number> = {};
    r.capturar = await medir('/#/capturar', 'captura');
    r.inicio = await medir(`/#/w/${esp}`, 'inicio');
    r.paginaDirecta = await medir(`/#/w/${esp}/p/PAGMUCHAS-00500`, 'editor');
    // flujo habitual: abrir la app y tocar una página cuando el editor ya se ha precargado en segundo plano
    await page.goto('about:blank'); await page.goto(`/#/w/${esp}`);
    await page.getByRole('heading', { name: /Recientes/ }).waitFor();
    await page.waitForTimeout(2500);
    const t0 = await page.evaluate(() => performance.now());
    await page.evaluate((esp) => { location.hash = `#/w/${esp}/p/PAGMUCHAS-00700`; }, esp);
    r.inicioAPagina = (await listo('editor')) - Math.round(t0);
    console.log('F2', JSON.stringify(r));
    await info.attach('f2-medidas', { body: JSON.stringify(r, null, 2), contentType: 'application/json' });
    expect(r.capturar).toBeLessThan(1000);
    expect(r.inicio).toBeLessThan(1000);
    expect(r.inicioAPagina).toBeLessThan(1200);
    // la búsqueda funciona aunque el índice se construya en segundo plano
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.getByRole('button', { name: /Abrir barra lateral/ }).click().catch(() => {});
    await page.keyboard.press('Control+k');
    await page.keyboard.type('Página 999');
    await expect(page.getByRole('option', { name: /Página 999/ }).first()).toBeVisible();
  });
});
