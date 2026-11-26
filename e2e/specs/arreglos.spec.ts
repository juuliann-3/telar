// Arreglos de replica-entrepreneur (F1–F7)
import { test, expect } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { abrirPagina, axe, nuevoEspacio, pagina, vigilar } from './ayuda';

let errores: string[] = [];
test.beforeEach(({ page }) => { errores = vigilar(page); });
test.afterEach(() => { expect(errores, 'errores de consola').toEqual([]); });

test.describe('F3 captura rápida', () => {
  test('F3-H1 apuntar desde el atajo guarda en la nota de hoy @movil', async ({ page }, info) => {
    await nuevoEspacio(page, 'Captura', false);
    await page.goto('/#/capturar');
    const caja = page.getByLabel('Nota rápida');
    await expect(caja).toBeFocused();
    await page.keyboard.type('comprar pan');
    await page.getByRole('button', { name: 'Guardar en la nota de hoy' }).click();
    await expect(page.getByRole('status')).toContainText('Guardado a las');
    await expect(caja).toHaveValue('');
    await caja.fill('segunda idea');
    await caja.press('Control+Enter');
    await expect(caja).toHaveValue('');
    expect(await axe(page, info, 'capturar')).toEqual([]);
    await page.getByRole('link', { name: 'Ver la nota de hoy' }).click();
    await expect(page.locator('.editor-notas')).toContainText('comprar pan');
    await expect(page.locator('.editor-notas')).toContainText('segunda idea');
  });
  test('F3-E1 sin espacios propone crear uno', async ({ page }) => {
    await page.goto('/#/capturar');
    await expect(page.getByRole('link', { name: 'Crear uno' })).toBeVisible();
  });
});

test.describe('F5 empezar simple', () => {
  test('F5-H1 espacio nuevo en blanco por defecto y barra sin lo avanzado', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByLabel(/Incluir páginas de ejemplo/)).not.toBeChecked();
    await page.getByLabel('Nombre').fill('Simple');
    await page.getByRole('button', { name: 'Crear espacio' }).click();
    const nav = page.getByRole('link', { name: 'Calendario' });
    await expect(nav).toBeVisible();
    await expect(page.getByRole('link', { name: 'Grafo' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Etiquetas' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Plantillas' })).toHaveCount(0);
    // al enlazar y etiquetar, aparecen
    await page.getByRole('button', { name: 'Nueva página' }).last().click();
    await page.getByLabel('Título de la página').fill('Una');
    await page.keyboard.press('Enter');
    await page.keyboard.type('ver [[Otra]] #idea ');
    await expect(page.getByRole('link', { name: 'Grafo' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Etiquetas' })).toBeVisible();
  });
});

test.describe('F7 colores propios', () => {
  test('F7-H1 cambiar el color de una opción y colorear filas por estado', async ({ page }, info) => {
    await nuevoEspacio(page);
    await abrirPagina(page, 'Tareas de la web');
    const fila = page.getByRole('row').filter({ hasText: 'Elegir dominio' });
    await fila.getByRole('button', { name: /^Estado/ }).click();
    await page.getByRole('button', { name: 'Color de Hecho' }).click();
    await page.getByRole('radio', { name: 'rosa' }).click();
    await page.keyboard.press('Escape');
    await expect.poll(async () => ((await pagina(page, 'Tareas de la web'))!.base as { propiedades: { opciones?: { valor: string; color: string }[] }[] }).propiedades[0].opciones?.find((o) => o.valor === 'Hecho')?.color).toBe('pink');
    await page.getByRole('button', { name: 'Opciones de la vista' }).click();
    await page.getByLabel(/Color de las filas/).selectOption({ label: 'Según Estado' });
    await page.keyboard.press('Escape');
    await expect(fila).toHaveClass(/bg-tag-pink-bg/);
    expect(await axe(page, info, 'filas-color')).toEqual([]);
  });
});

test.describe('F6 asistente de sync', () => {
  test('F6-H1 pasos con enlaces rellenados y error explicado', async ({ page, context }, info) => {
    await context.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{"message":"Not Found"}', headers: { 'content-type': 'application/json' } }));
    const esp = await nuevoEspacio(page, 'Sync', false);
    await page.goto(`/#/w/${esp}/ajustes`);
    const pasos = page.getByRole('list', { name: 'Pasos para conectar GitHub' });
    await expect(pasos.getByRole('listitem')).toHaveCount(3);
    await page.getByLabel('Repositorio de datos (privado)').fill('julian/mis-notas');
    await expect(page.getByRole('link', { name: /Crear el repositorio en GitHub/ })).toHaveAttribute('href', /github\.com\/new\?name=mis-notas&visibility=private/);
    const tok = page.getByRole('link', { name: /Crear el token en GitHub/ });
    await expect(tok).toHaveAttribute('href', /personal-access-tokens\/new\?.*contents=write/);
    await expect(tok).toHaveAttribute('href', /target_name=julian/);
    await page.getByLabel('Token de GitHub').fill('github_pat_prueba');
    await page.getByRole('button', { name: 'Conectar' }).click();
    await expect(page.getByRole('alert')).toContainText('No encuentro «julian/mis-notas»');
    expect(await axe(page, info, 'asistente-sync')).toEqual([]);
  });
});

test.describe('F4 importar export en Markdown y CSV', () => {
  test('F4-H1 un .zip partido (zip dentro de zip) llega con su base', async ({ page }, info) => {
    const A = 'a'.repeat(32), B = 'b'.repeat(32), D = 'd'.repeat(32);
    const parte = zipSync({
      [`Proyectos ${A}.md`]: strToU8(`# Proyectos\n\nVer [Tareas](Proyectos%20${A}/Tareas%20${B}.csv).\n`),
      [`Proyectos ${A}/Tareas ${B}.csv`]: strToU8('Name,Estado,Fecha\nElegir dominio,Hecho,"November 22, 2026"\nPublicar,Por hacer,"December 4, 2026"\n'),
      [`Proyectos ${A}/Tareas ${B}/Elegir dominio ${D}.md`]: strToU8('# Elegir dominio\n\nEstado: Hecho\nFecha: November 22, 2026\n\nComparar precios.\n'),
    });
    const exp = zipSync({ 'Export-Part-1.zip': parte });
    const dir = mkdtempSync(join(tmpdir(), 'exp-'));
    const ruta = join(dir, 'export.zip');
    writeFileSync(ruta, exp);
    await nuevoEspacio(page, 'Base', false);
    await page.goto('/#/ajustes');
    await page.getByLabel('Archivo .zip para importar').setInputFiles(ruta);
    const dlg = page.getByRole('dialog', { name: 'Importación terminada' });
    await expect(dlg).toContainText('1 base(s) de datos con 2 registro(s)');
    expect(await axe(page, info, 'informe-import')).toEqual([]);
    await dlg.getByRole('button', { name: 'Abrir el espacio' }).click();
    await abrirPagina(page, 'Tareas');
    const fila = page.getByRole('row').filter({ hasText: 'Elegir dominio' });
    await expect(fila).toContainText('Hecho');
    await expect(fila).toContainText('22 nov');
    await expect(page.getByRole('tab', { name: 'Tablero' })).toBeVisible();
  });
});
