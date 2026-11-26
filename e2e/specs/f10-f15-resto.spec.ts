import { test, expect } from '@playwright/test';
import { abrirPagina, cuerpo, nuevoEspacio, pagina, vigilar } from './ayuda';

let errores: string[] = [];
test.beforeEach(({ page }) => { errores = vigilar(page); });
test.afterEach(() => { expect(errores, 'errores de consola').toEqual([]); });

const hoyISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

test.describe('F10 Calendario y nota diaria', () => {
  test('F10-H1 clic en un día abre su nota diaria y se navega entre días', async ({ page }) => {
    const esp = await nuevoEspacio(page);
    await page.goto(`/#/w/${esp}/calendario`);
    // el día de hoy dentro de su celda (la cuadrícula también enseña días del mes anterior y siguiente con el mismo número)
    const hoyLargo = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    await page.getByRole('gridcell', { name: new RegExp(`^${hoyLargo}`) }).getByRole('button', { name: `Abrir nota del ${new Date().getDate()}` }).click();
    await expect(page.getByLabel('Título de la página')).toHaveValue(hoyISO());
    await page.getByRole('button', { name: 'Día siguiente' }).click();
    const m = new Date(); m.setDate(m.getDate() + 1);
    await expect(page.getByLabel('Título de la página')).toHaveValue(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-${String(m.getDate()).padStart(2, '0')}`);
  });

  test('F10-E1 el «+» de un día crea un evento en la base «Eventos»', async ({ page }) => {
    const esp = await nuevoEspacio(page, 'cal', false);
    await page.goto(`/#/w/${esp}/calendario`);
    await page.getByRole('gridcell').nth(10).hover();
    await page.getByRole('button', { name: /^Crear el / }).nth(10).click();
    await expect(page.getByText('He creado la base «Eventos»')).toBeVisible();
    await expect(page.getByLabel('Propiedades').getByText('Fecha', { exact: true })).toBeVisible();
  });

  test.describe('zonas horarias', () => {
    for (const tz of ['Europe/Madrid', 'America/New_York', 'Pacific/Auckland']) {
      test.use({ timezoneId: tz });
      test(`F10-E2 fecha en día de cambio de hora se ve en su día (${tz})`, async ({ page }) => {
        const esp = await nuevoEspacio(page);
        await abrirPagina(page, 'Tareas de la web');
        await page.getByRole('row').filter({ hasText: 'Publicar' }).getByRole('button', { name: /^Fecha/ }).click();
        // escribir la fecha a mano no es posible en el selector: se usa el valor guardado
        await page.keyboard.press('Escape');
        await page.evaluate(() => new Promise<void>((res) => {
          const r = indexedDB.open('notas-hibrida');
          r.onsuccess = () => {
            const st = r.result.transaction('paginas', 'readwrite').objectStore('paginas');
            const g = st.getAll();
            g.onsuccess = () => { const p = g.result.find((x: { titulo: string }) => x.titulo === 'Publicar'); p.propiedades.fecha = '2026-03-29'; st.put(p).onsuccess = () => res(); };
          };
        }));
        await page.goto(`/#/w/${esp}/calendario`);
        await page.reload();
        // retroceder hasta marzo de 2026
        for (let i = 0; i < 24; i++) {
          if (await page.getByRole('heading', { name: 'Marzo de 2026' }).isVisible()) break;
          await page.getByRole('button', { name: new Date() > new Date('2026-03-15') ? 'Mes anterior' : 'Mes siguiente' }).click();
        }
        await expect(page.getByRole('gridcell', { name: /domingo, 29 de marzo/ }).getByRole('button', { name: /Publicar/ })).toBeVisible();
      });
    }
  });

  test('F10-E3 en móvil el calendario es una agenda @solomovil', async ({ page }) => {
    const esp = await nuevoEspacio(page);
    await page.goto(`/#/w/${esp}/calendario`);
    await expect(page.getByRole('grid')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Nota diaria/ }).first()).toBeVisible();
  });
});

test.describe('F11 Plantillas', () => {
  test('F11-H1 página vacía: usar plantilla rellena variables', async ({ page }) => {
    await nuevoEspacio(page);
    await page.keyboard.press('Alt+n');
    await page.getByLabel('Título de la página').fill('Reunión con tutor');
    await page.keyboard.press('Tab');
    await page.getByRole('button', { name: /Reunión$/ }).click();
    await expect.poll(() => cuerpo(page, 'Reunión con tutor')).toContain(`**Fecha:** ${hoyISO()}`);
  });

  test('F11-E1 plantilla diaria configurada se aplica a la nota del día', async ({ page }) => {
    const esp = await nuevoEspacio(page);
    await page.goto(`/#/w/${esp}/plantillas`);
    await page.getByRole('listitem').filter({ has: page.getByRole('link', { name: /Diario$/ }) }).getByRole('button', { name: 'Usar para el diario' }).click();
    const m = new Date(); m.setDate(m.getDate() + 3);
    const f = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}-${String(m.getDate()).padStart(2, '0')}`;
    await page.goto(`/#/w/${esp}/diario/${f}`);
    await expect(page.getByLabel('Título de la página')).toHaveValue(f);
    await expect.poll(() => cuerpo(page, f)).toContain('## Hoy');
  });
});

test.describe('F12 Publicar', () => {
  test('F12-N1 sin GitHub configurado explica qué falta', async ({ page }) => {
    await nuevoEspacio(page);
    await abrirPagina(page, 'Bienvenida');
    await page.getByRole('button', { name: 'Compartir' }).click();
    await expect(page.getByRole('dialog').getByText(/necesitas conectar GitHub/)).toBeVisible();
  });
});

test.describe('F13 Etiquetas', () => {
  test('F13-H1 lista de etiquetas con subetiquetas y filtrado', async ({ page }) => {
    const esp = await nuevoEspacio(page);
    await page.goto(`/#/w/${esp}/etiquetas`);
    await page.getByRole('link', { name: '#proyecto/web' }).click();
    await expect(page.getByRole('heading', { name: '#proyecto/web' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Web personal/ })).toBeVisible();
  });

  test('F13-E1 añadir etiqueta desde las propiedades', async ({ page }) => {
    await nuevoEspacio(page);
    await abrirPagina(page, 'Web personal');
    await page.getByLabel('Añadir etiqueta').fill('urgente');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await pagina(page, 'Web personal'))!.propiedades).toMatchObject({ tags: ['proyecto/web', 'urgente'] });
  });
});

test.describe('F14 Borrar y recuperar', () => {
  test('F14-H1 borrar con deshacer', async ({ page }) => {
    await nuevoEspacio(page);
    await page.getByRole('tree', { name: 'Páginas' }).getByText('Lecturas').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Mover a la papelera' }).click();
    await page.getByRole('button', { name: 'Deshacer' }).click();
    await expect(page.getByRole('tree', { name: 'Páginas' }).getByText('Lecturas')).toBeVisible();
  });

  test('F14-E1 subpáginas van con su madre y vuelven al restaurar', async ({ page }) => {
    const esp = await nuevoEspacio(page);
    await page.getByRole('tree', { name: 'Páginas' }).getByText('Proyectos').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Mover a la papelera' }).click();
    await page.goto(`/#/w/${esp}/papelera`);
    await expect(page.getByText(/\+\d+ subpágina\(s\)/)).toBeVisible();
    await page.getByRole('button', { name: 'Restaurar' }).click();
    await page.getByRole('link', { name: /Papelera/ }).click();
    await abrirPagina(page, 'Ideas sueltas');
  });

  test('F14-E2 vaciar papelera pide confirmación', async ({ page }) => {
    const esp = await nuevoEspacio(page);
    await page.getByRole('tree', { name: 'Páginas' }).getByText('Lecturas').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Mover a la papelera' }).click();
    await page.goto(`/#/w/${esp}/papelera`);
    await page.getByRole('button', { name: 'Vaciar papelera' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Vaciar' }).click();
    await expect(page.getByText('La papelera está vacía')).toBeVisible();
    expect(await pagina(page, 'Lecturas')).toBeUndefined();
  });
});

test.describe('F15 Exportar', () => {
  test('F15-H1 exportar .zip desde ajustes', async ({ page }) => {
    const esp = await nuevoEspacio(page);
    await page.goto(`/#/w/${esp}/ajustes`);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Exportar a \.zip/ }).click()]);
    expect(dl.suggestedFilename()).toBe('Mis notas.zip');
    const { unzipSync } = await import('fflate');
    const fs = await import('node:fs');
    const files = Object.keys(unzipSync(new Uint8Array(fs.readFileSync((await dl.path())!))));
    expect(files).toContain('Mis notas/Proyectos/Web personal/Tareas de la web.md');
    expect(files).toContain('Mis notas/_plantillas/Reunión.md');
  });
});
