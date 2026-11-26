// replica-build 26-11-2026: los 5 huecos de replica-diff
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { abrirPagina, axe, nuevoEspacio, vigilar } from './ayuda';

let errores: string[] = [];
test.beforeEach(({ page }) => { errores = vigilar(page); });
test.afterEach(() => { expect(errores, 'errores de consola').toEqual([]); });

/** Cambia el cuerpo Markdown de una página directamente en IndexedDB (hay que recargar después). */
async function ponerCuerpo(page: Page, titulo: string, cuerpo: string) {
  await page.evaluate(({ titulo, cuerpo }) => new Promise<void>((res) => {
    const r = indexedDB.open('notas-hibrida');
    r.onsuccess = () => {
      const st = r.result.transaction('paginas', 'readwrite').objectStore('paginas');
      const g = st.getAll();
      g.onsuccess = () => { const p = g.result.find((x: { titulo: string }) => x.titulo === titulo); p.cuerpo = cuerpo; st.put(p).onsuccess = () => res(); };
    };
  }), { titulo, cuerpo });
}

test.describe('Saltar al encabezado', () => {
  test('H1-H1 [[página#encabezado]] abre la página en ese encabezado; [[#encabezado]] salta dentro @movil', async ({ page }) => {
    await nuevoEspacio(page);
    const relleno = Array.from({ length: 40 }, (_, i) => `Párrafo de relleno número ${i + 1}.`).join('\n\n');
    await ponerCuerpo(page, 'Apuntes de Álgebra', `## Tema 1\n\n${relleno}\n\n## Tema 3: matrices\n\nDeterminantes.\n\nVolver a [[#Tema 1]]`);
    await ponerCuerpo(page, 'Ideas sueltas', 'Repasar [[Apuntes de Álgebra#Tema 3: matrices|las matrices]].');
    await page.reload();
    await abrirPagina(page, 'Ideas sueltas');
    await page.getByRole('link', { name: 'las matrices' }).click();
    await expect(page.getByLabel('Título de la página')).toHaveValue('Apuntes de Álgebra');
    expect(page.url()).toContain('/~/');
    const h3 = page.locator('.editor-notas h2', { hasText: 'Tema 3: matrices' });
    await expect(h3).toBeInViewport();
    await page.getByRole('link', { name: '› Tema 1' }).click();
    await expect(page.locator('.editor-notas h2', { hasText: /^Tema 1$/ })).toBeInViewport();
  });
});

test.describe('Portadas', () => {
  test('P1-H1 degradado, imagen por enlace y enlace roto @movil', async ({ page, context }, info) => {
    await context.route('https://imagenes.ejemplo/foto.png', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: readFileSync('public/icono-512.png') }));
    await context.route('https://imagenes.ejemplo/rota.png', (r) => r.fulfill({ status: 404, body: '' }));
    await nuevoEspacio(page);
    await abrirPagina(page, 'Proyectos');
    await page.getByRole('button', { name: 'Añadir portada' }).click();
    await page.getByRole('radio', { name: 'Naranja y rosa' }).click();
    await expect(page.locator('.portada.degradado-3').first()).toBeVisible();
    expect(await axe(page, info, 'portada')).toEqual([]);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Cambiar portada' }).click();
    await page.getByLabel('Imagen desde un enlace').fill('http://inseguro/foto.png');
    await page.getByRole('button', { name: 'Usar esta imagen' }).click();
    await expect(page.getByText('Pega un enlace que empiece por https://')).toBeVisible();
    await page.getByLabel('Imagen desde un enlace').fill('https://imagenes.ejemplo/foto.png');
    await page.getByRole('button', { name: 'Usar esta imagen' }).click();
    await expect(page.locator('.portada img')).toHaveJSProperty('complete', true);
    await page.getByLabel('Imagen desde un enlace').fill('https://imagenes.ejemplo/rota.png');
    await page.getByRole('button', { name: 'Usar esta imagen' }).click();
    await expect(page.getByText('No se pudo cargar la imagen de portada')).toBeVisible();
    await page.getByRole('button', { name: 'Quitar portada' }).click();
    await expect(page.locator('.portada')).toHaveCount(0);
  });
});

test.describe('Relaciones entre bases', () => {
  test('R1-H1 crear una relación, enlazar, crear registro desde la relación y abrirlo', async ({ page }, info) => {
    await nuevoEspacio(page);
    await abrirPagina(page, 'Tareas de la web');
    await page.getByRole('button', { name: 'Añadir propiedad' }).click();
    await page.getByLabel('Nombre de la nueva propiedad').fill('Depende de');
    await page.getByRole('button', { name: /^Relación/ }).click();
    await page.getByRole('button', { name: /Tareas de la web \(esta misma\)/ }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('columnheader', { name: /Depende de/ })).toBeVisible();
    const fila = page.getByRole('row').filter({ has: page.getByRole('button', { name: 'Abrir Publicar', exact: true }) });
    await fila.getByRole('button', { name: /^Depende de/ }).click();
    await page.getByRole('option', { name: /Diseñar la portada/ }).click();
    await page.getByLabel('Buscar registro').fill('Probar en el móvil');
    await page.keyboard.press('Enter');
    expect(await axe(page, info, 'relacion')).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(fila).toContainText('Diseñar la portada');
    await expect(fila).toContainText('Probar en el móvil');
    await expect(page.getByRole('button', { name: 'Abrir Probar en el móvil', exact: true })).toBeVisible(); // creado en la base
    await fila.getByRole('button', { name: /^Depende de/ }).click();
    await page.getByRole('list', { name: 'Enlazados' }).getByRole('button', { name: 'Abrir Diseñar la portada' }).click();
    await expect(page.getByLabel('Título de la página')).toHaveValue('Diseñar la portada');
  });
});

test.describe('Accesibilidad de los editores de celda', () => {
  test('A2-E1 editor de selección abierto: sin violaciones', async ({ page }, info) => {
    await nuevoEspacio(page);
    await abrirPagina(page, 'Tareas de la web');
    await page.getByRole('row').filter({ has: page.getByRole('button', { name: 'Abrir Publicar', exact: true }) }).getByRole('button', { name: /^Estado/ }).click();
    await expect(page.getByLabel('Buscar opción')).toBeVisible();
    expect(await axe(page, info, 'editor-seleccion')).toEqual([]);
  });
});

test.describe('Pestañas', () => {
  test('T1-H1 Ctrl+clic abre pestaña, se cambia, se recuerda y se cierra', async ({ page }, info) => {
    await nuevoEspacio(page);
    await abrirPagina(page, 'Bienvenida');
    const arbol = page.getByRole('tree', { name: 'Páginas' });
    const barra = page.getByRole('navigation', { name: 'Pestañas' });
    await expect(barra).toHaveCount(0); // con una sola no hay barra
    await arbol.getByText('Lecturas', { exact: true }).click({ modifiers: ['ControlOrMeta'] });
    await expect(page.getByLabel('Título de la página')).toHaveValue('Lecturas');
    await expect(barra.getByRole('link')).toHaveCount(2);
    await expect(barra.getByRole('link', { name: /Lecturas/ })).toHaveAttribute('aria-current', 'page');
    expect(await axe(page, info, 'pestanas')).toEqual([]);
    // un clic normal sustituye la pestaña activa
    await arbol.getByText('Proyectos', { exact: true }).click();
    await expect(barra.getByRole('link')).toHaveCount(2);
    await expect(barra.getByRole('link', { name: /Proyectos/ })).toHaveAttribute('aria-current', 'page');
    await expect(barra.getByRole('link', { name: /Lecturas/ })).toHaveCount(0);
    // cambiar de pestaña
    await barra.getByRole('link', { name: /Bienvenida/ }).click();
    await expect(page.getByLabel('Título de la página')).toHaveValue('Bienvenida');
    // se recuerdan al recargar
    await page.reload();
    await expect(barra.getByRole('link')).toHaveCount(2);
    // cerrar la activa lleva a la otra y la barra desaparece
    await barra.getByRole('button', { name: 'Cerrar pestaña Bienvenida' }).click();
    await expect(page.getByLabel('Título de la página')).toHaveValue('Proyectos');
    await expect(barra).toHaveCount(0);
  });
});

test.describe('Bases sobre todas las páginas', () => {
  test('B5-H1 base que muestra las páginas con una etiqueta, añade sus columnas y crea una que cumple', async ({ page }, info) => {
    await nuevoEspacio(page);
    // una base nueva desde la paleta
    await page.keyboard.press('Control+Shift+p');
    await page.getByRole('option', { name: 'Nueva base de datos' }).click();
    await page.getByLabel('Título de la página').fill('Todo lo de la web');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Opciones de la vista' }).click();
    await page.getByLabel('Páginas de todo el espacio que…').click();
    await expect(page.getByLabel('Páginas de todo el espacio que…')).toBeChecked();
    await page.getByLabel('tengan la etiqueta').fill('proyecto');
    await page.getByLabel('tengan la etiqueta').press('Enter');
    await expect(page.getByText(/^1 página\./)).toBeVisible(); // «Web personal» tiene #proyecto/web
    expect(await axe(page, info, 'origen-consulta')).toEqual([]);
    await page.keyboard.press('Escape'); // «Estado» ya es columna de la base nueva: no hay nada que sugerir
    const fila = page.getByRole('row').filter({ has: page.getByRole('button', { name: 'Abrir Web personal', exact: true }) });
    await expect(fila).toContainText('En curso');
    // crear desde la base: nace con la etiqueta y aparece
    await page.getByRole('button', { name: 'Nuevo' }).click();
    await page.getByLabel('Título del registro').fill('Rediseño');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Cerrar' }).click();
    await expect(page.getByRole('button', { name: 'Abrir Rediseño', exact: true })).toBeVisible();
  });
});
