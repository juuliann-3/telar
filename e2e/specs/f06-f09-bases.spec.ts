import { test, expect, type Page } from '@playwright/test';
import { abrirPagina, editor, nuevoEspacio, pagina, vigilar } from './ayuda';

let errores: string[] = [];
test.beforeEach(({ page }) => { errores = vigilar(page); });
test.afterEach(() => { expect(errores, 'errores de consola').toEqual([]); });

const abrirTareas = async (page: Page) => { await nuevoEspacio(page); await abrirPagina(page, 'Tareas de la web'); };
const fila = (page: Page, t: string) => page.getByRole('row').filter({ hasText: t });

test.describe('F06 Crear una base y añadir registros', () => {
  test('F06-H1 /base crea una base en línea, nueva fila y editar celdas', async ({ page }) => {
    await nuevoEspacio(page, 'B', false);
    await page.keyboard.press('Alt+n');
    await page.getByLabel('Título de la página').fill('Proyecto');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/base de datos');
    await page.keyboard.press('Enter');
    const base = page.locator('.base-view');
    await expect(base.getByRole('link', { name: /Base de datos/ })).toBeVisible({ timeout: 15_000 });
    await base.getByRole('button', { name: 'Crear el primero' }).click();
    await page.getByLabel('Título del registro').fill('Primera tarea');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: /^Estado: vacío/i }).click();
    await page.getByRole('button', { name: 'En curso', exact: true, pressed: false }).click();
    await page.getByRole('button', { name: 'Cerrar' }).click();
    await expect(fila(page, 'Primera tarea')).toContainText('En curso');
  });

  test('F06-N1 número no válido muestra error y no se guarda', async ({ page }) => {
    await abrirTareas(page);
    await fila(page, 'Publicar').getByRole('button', { name: /^Horas/ }).click();
    await page.keyboard.type('mucho');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Escribe un número')).toBeVisible();
    await page.keyboard.press('Escape');
    expect((await pagina(page, 'Publicar'))!.propiedades).not.toHaveProperty('horas');
  });

  test('F06-E1 cambiar texto→número conserva los valores convertibles', async ({ page }) => {
    await abrirTareas(page);
    await page.getByRole('button', { name: 'Añadir propiedad' }).click();
    await page.getByLabel('Nombre de la nueva propiedad').fill('Coste');
    await page.getByRole('dialog').getByRole('button', { name: 'Texto' }).click();
    await page.keyboard.press('Escape');
    await fila(page, 'Publicar').getByRole('button', { name: /^Coste/ }).click();
    await page.keyboard.type('12,5');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Columna Coste: opciones' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Número', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await pagina(page, 'Publicar'))!.propiedades).toMatchObject({ coste: 12.5 });
  });

  test('F06-E2 borrar una opción en uso la quita de los registros', async ({ page }) => {
    await abrirTareas(page);
    page.once('dialog', (d) => d.accept());
    await fila(page, 'Elegir dominio').getByRole('button', { name: /^Estado/ }).click();
    await page.getByRole('button', { name: 'Borrar opción Hecho' }).click();
    await expect.poll(async () => (await pagina(page, 'Elegir dominio'))!.propiedades).not.toHaveProperty('estado');
  });

  test('F06-E3 título de registro de 60 caracteres no rompe la tabla @movil', async ({ page }) => {
    await abrirTareas(page);
    await page.getByRole('button', { name: 'Nuevo', exact: true }).click();
    await page.getByLabel('Título del registro').fill('Un título larguísimo para comprobar que nada se desborda ahí');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Cerrar' }).click();
    const celda = fila(page, 'Un título larguísimo').getByRole('button').first();
    await expect(celda).toBeVisible();
    expect((await celda.boundingBox())!.height).toBeLessThan(40);
  });
});

test.describe('F07 Cambiar de vista', () => {
  test('F07-H1 tablero: arrastrar cambia el estado', async ({ page }) => {
    await abrirTareas(page);
    await page.getByRole('tab', { name: 'Tablero' }).click();
    await page.getByRole('region', { name: 'Columna En curso' }).getByRole('button', { name: /Diseñar la portada/ }).dragTo(page.getByRole('region', { name: 'Columna Hecho' }));
    await expect.poll(async () => (await pagina(page, 'Diseñar la portada'))!.propiedades).toMatchObject({ estado: 'Hecho' });
  });

  test('F07-H2 calendario de la base: arrastrar cambia la fecha', async ({ page }) => {
    await abrirTareas(page);
    await page.getByRole('tab', { name: 'Calendario' }).click();
    const antes = (await pagina(page, 'Publicar'))!.propiedades as { fecha: string };
    const destino = new Date(antes.fecha + 'T00:00:00'); destino.setDate(destino.getDate() - 1);
    const nombre = destino.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    // si la fecha está en el mes siguiente, avanzar
    if (destino.getMonth() !== new Date().getMonth()) await page.getByRole('button', { name: 'Mes siguiente' }).click();
    await page.getByRole('gridcell').getByRole('button', { name: 'Publicar' }).dragTo(page.getByRole('gridcell', { name: nombre }));
    await expect.poll(async () => ((await pagina(page, 'Publicar'))!.propiedades as { fecha: string }).fecha).not.toBe(antes.fecha);
  });

  test('F07-E1 tablero sin propiedad de selección explica qué hacer', async ({ page }) => {
    await abrirTareas(page);
    await page.getByRole('tab', { name: 'Tablero' }).click();
    await page.getByRole('button', { name: 'Opciones de la vista' }).click();
    await page.getByLabel('Columnas según').selectOption('');
    await page.keyboard.press('Escape');
    await expect(page.getByText('Elige cómo agrupar')).toBeVisible();
  });
});

test.describe('F08 Filtrar y ordenar', () => {
  test('F08-H1 filtro «Estado no es Hecho» y quitarlo', async ({ page }) => {
    await abrirTareas(page);
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await page.getByRole('button', { name: 'Añadir filtro' }).click();
    await page.getByLabel('Condición').selectOption('no_es');
    await page.getByLabel('Valor').selectOption('Hecho');
    await page.keyboard.press('Escape');
    await expect(fila(page, 'Elegir dominio')).toHaveCount(0);
    await page.getByRole('button', { name: /^Quitar Estado/ }).click();
    await expect(fila(page, 'Elegir dominio')).toHaveCount(1);
  });

  test('F08-E1 crear con un filtro «es» activo: el registro no desaparece', async ({ page }) => {
    await abrirTareas(page);
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await page.getByRole('button', { name: 'Añadir filtro' }).click();
    await page.getByLabel('Condición').selectOption('es');
    await page.getByLabel('Valor').selectOption('Hecho');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Nuevo', exact: true }).click();
    await page.getByLabel('Título del registro').fill('Hecha nueva');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Cerrar' }).click();
    await expect(fila(page, 'Hecha nueva')).toBeVisible();
  });

  test('F08-E2 ordenar por título descendente', async ({ page }) => {
    await abrirTareas(page);
    await page.getByRole('button', { name: 'Ordenar' }).click();
    await page.getByRole('button', { name: 'Añadir orden' }).click();
    await page.getByLabel('Dirección').selectOption('desc');
    await page.keyboard.press('Escape');
    const titulos = await page.locator('tbody tr td:first-child button').allTextContents();
    expect(titulos).toEqual([...titulos].sort((a, b) => b.localeCompare(a, 'es')));
  });
});

test.describe('F09 Registro como página', () => {
  test('F09-H1 panel lateral con bloques y abrir como página con propiedades tipadas', async ({ page }) => {
    await abrirTareas(page);
    await fila(page, 'Publicar').getByRole('button', { name: 'Abrir Publicar' }).click();
    await page.getByRole('dialog').locator('.editor-notas [contenteditable="true"]').click();
    await page.keyboard.type('Notas del registro');
    await page.waitForTimeout(700);
    await page.getByRole('link', { name: 'Abrir como página' }).click();
    await expect(page.getByLabel('Título de la página')).toHaveValue('Publicar');
    await expect(page.getByLabel('Propiedades').getByText('Estado', { exact: true })).toBeVisible();
    await expect(editor(page)).toContainText('Notas del registro');
  });
});
