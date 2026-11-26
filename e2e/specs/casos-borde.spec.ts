// replica-test 26-11-2026: casos de borde de los arreglos F1–F7
import { test, expect, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { abrirPagina, axe, cuerpo, nuevoEspacio, vigilar } from './ayuda';
import { sembrarBase } from './rendimiento';

let errores: string[] = [];
test.beforeEach(({ page }) => { errores = vigilar(page); });
test.afterEach(() => { expect(errores, 'errores de consola').toEqual([]); });

const notaDeHoy = async (page: Page) => {
  const hoy = new Date(); const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
  return cuerpo(page, iso);
};

test.describe('F3 captura: bordes', () => {
  test('F3-E4 lo escrito sin guardar sobrevive a recargar @movil', async ({ page }) => {
    await nuevoEspacio(page, 'C', false);
    await page.goto('/#/capturar');
    await page.getByLabel('Nota rápida').fill('no quiero perder esto');
    await page.reload();
    await expect(page.getByLabel('Nota rápida')).toHaveValue('no quiero perder esto');
    await page.getByRole('button', { name: 'Guardar en la nota de hoy' }).click();
    await expect(page.getByRole('status')).toContainText('Guardado');
    await page.reload();
    await expect(page.getByLabel('Nota rápida')).toHaveValue('');
  });
  test('F3-E2 doble clic en guardar apunta una sola vez', async ({ page }) => {
    await nuevoEspacio(page, 'C', false);
    await page.goto('/#/capturar');
    await page.getByLabel('Nota rápida').fill('solo una vez');
    await page.getByRole('button', { name: 'Guardar en la nota de hoy' }).dblclick();
    await expect(page.getByRole('status')).toContainText('Guardado');
    await page.waitForTimeout(500);
    expect(((await notaDeHoy(page)) ?? '').match(/solo una vez/g)).toHaveLength(1);
  });
  test('F3-E5 sin conexión también apunta', async ({ page, context }) => {
    await nuevoEspacio(page, 'C', false);
    await page.goto('/#/capturar');
    await page.waitForTimeout(1500); // que el service worker termine de instalarse
    await context.setOffline(true);
    await page.getByLabel('Nota rápida').fill('en el metro');
    await page.getByLabel('Nota rápida').press('Control+Enter');
    await expect(page.getByRole('status')).toContainText('Guardado');
    await context.setOffline(false);
  });
});

test.describe('F1 bases grandes: bordes', () => {
  test('F1-E1 base de 250 filas incrustada en una página: se dibuja por partes y llega al final', async ({ page }) => {
    test.setTimeout(90_000);
    const esp = await nuevoEspacio(page);
    await sembrarBase(page, esp, 250);
    // una página con texto delante y la base incrustada (![[...]]), como la escribiría el usuario
    await page.evaluate(() => new Promise<void>((res) => {
      const r = indexedDB.open('notas-hibrida');
      r.onsuccess = () => {
        const st = r.result.transaction('paginas', 'readwrite').objectStore('paginas');
        const g = st.getAll();
        g.onsuccess = () => { const p = g.result.find((x: { titulo: string }) => x.titulo === 'Proyectos'); p.cuerpo = 'Introducción larga.\n\n'.repeat(8) + '![[Base grande]]\n'; st.put(p).onsuccess = () => res(); };
      };
    }));
    await page.reload();
    await expect(page.getByRole('heading', { name: /Recientes/ })).toBeVisible();
    await abrirPagina(page, 'Proyectos');
    const base = page.locator('.base-view').filter({ has: page.getByRole('link', { name: /Base grande/ }) });
    await expect(base.getByRole('button', { name: 'Abrir Registro 1', exact: true })).toBeVisible({ timeout: 15_000 });
    expect(await base.locator('tbody tr').count()).toBeLessThan(100);
    await page.locator('main#contenido').evaluate((m) => m.scrollTo(0, m.scrollHeight));
    await expect(base.getByRole('button', { name: 'Abrir Registro 250', exact: true })).toBeVisible();
  });
  test('F1-E2 agrupar y plegar en una tabla virtual; filas con aria-rowindex', async ({ page }) => {
    test.setTimeout(90_000);
    const esp = await nuevoEspacio(page);
    const id = await sembrarBase(page, esp, 600);
    await page.reload();
    await page.goto(`/#/w/${esp}/p/${id}`);
    await expect(page.getByRole('button', { name: 'Abrir Registro 1', exact: true })).toBeVisible();
    const filas = page.locator('.base-view tbody tr:not([aria-hidden])');
    await expect(filas.first()).toHaveAttribute('aria-rowindex', /\d+/);
    await page.getByRole('button', { name: 'Opciones de la vista' }).click();
    await page.getByLabel(/Agrupar filas por/).selectOption({ label: 'Estado' });
    await page.keyboard.press('Escape');
    const grupo = page.getByRole('button', { name: /Por hacer\s*200/ });
    await expect(grupo).toBeVisible();
    await grupo.click();
    await expect(grupo).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('button', { name: /En curso\s*200/ })).toBeVisible();
  });
});

test.describe('F6 / F7: bordes', () => {
  test('F6-N2 sin conexión al conectar: mensaje claro', async ({ page, context }) => {
    const esp = await nuevoEspacio(page, 'S', false);
    await page.goto(`/#/w/${esp}/ajustes`);
    await page.getByLabel('Repositorio de datos (privado)').fill('julian/telar-datos');
    await page.getByLabel('Token de GitHub').fill('github_pat_x');
    await context.route('https://api.github.com/**', (r) => r.abort('internetdisconnected'));
    await page.getByRole('button', { name: 'Conectar' }).click();
    await expect(page.getByRole('alert')).toContainText('Sin conexión con GitHub');
  });
  test('F6-E1 repositorio mal escrito: aviso en el campo antes de conectar', async ({ page }) => {
    const esp = await nuevoEspacio(page, 'S', false);
    await page.goto(`/#/w/${esp}/ajustes`);
    await page.getByLabel('Repositorio de datos (privado)').fill('mi repo');
    await expect(page.getByText('Debe ser usuario/nombre, sin espacios')).toBeVisible();
  });
  test('F7-E1 filas coloreadas en modo oscuro: contraste AA', async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await nuevoEspacio(page);
    await abrirPagina(page, 'Tareas de la web');
    await page.getByRole('button', { name: 'Opciones de la vista' }).click();
    await page.getByLabel(/Color de las filas/).selectOption({ label: 'Según Estado' });
    await page.keyboard.press('Escape');
    expect(await axe(page, info, 'filas-oscuro')).toEqual([]);
  });
});

test.describe('Más bordes', () => {
  test('F3-E6 dos pestañas: lo apuntado aparece en la nota de hoy abierta en la otra', async ({ page, context }) => {
    const esp = await nuevoEspacio(page, 'Dos', false);
    await page.goto(`/#/w/${esp}/diario/`);
    await expect(page.locator('.editor-notas [contenteditable="true"]').first()).toBeVisible();
    const otra = await context.newPage();
    await otra.goto('/#/capturar');
    await otra.getByLabel('Nota rápida').fill('desde la otra pestaña');
    await otra.getByLabel('Nota rápida').press('Control+Enter');
    await expect(otra.getByRole('status')).toContainText('Guardado');
    await expect(page.locator('.editor-notas')).toContainText('desde la otra pestaña', { timeout: 10_000 });
  });
  test('F5-E1 el grafo sigue accesible por su dirección y por la paleta aunque no esté en la barra', async ({ page }) => {
    const esp = await nuevoEspacio(page, 'Simple', false);
    await expect(page.getByRole('link', { name: 'Grafo' })).toHaveCount(0);
    await page.keyboard.press('Control+Shift+p');
    await expect(page.getByRole('option', { name: 'Ir al grafo' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.goto(`/#/w/${esp}/grafo`);
    await expect(page.getByRole('link', { name: 'Grafo' })).toBeVisible(); // estando ahí, se muestra
  });
  test('F4-E5 .zip con solo un CSV crea la base y sus filas', async ({ page }) => {
    const A = 'a'.repeat(32);
    const dir = mkdtempSync(join(tmpdir(), 'csv-'));
    const ruta = join(dir, 'libros.zip');
    writeFileSync(ruta, zipSync({ [`Libros ${A}.csv`]: strToU8('Name,Autor,Leído\nRayuela,Cortázar,Yes\nFicciones,Borges,No\n') }));
    await nuevoEspacio(page, 'x', false);
    await page.goto('/#/ajustes');
    await page.getByLabel('Archivo .zip para importar').setInputFiles(ruta);
    await expect(page.getByRole('dialog', { name: 'Importación terminada' })).toContainText('1 base(s) de datos con 2 registro(s)');
  });
});
