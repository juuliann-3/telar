// replica-test 26-11-2026 (tarde): bordes de los 5 huecos
import { test, expect, type Page } from '@playwright/test';
import { abrirPagina, nuevoEspacio, pagina, vigilar } from './ayuda';

let errores: string[] = [];
test.beforeEach(({ page }) => { errores = vigilar(page); });
test.afterEach(() => { expect(errores, 'errores de consola').toEqual([]); });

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
const relleno = Array.from({ length: 40 }, (_, i) => `Párrafo ${i + 1}.`).join('\n\n');

test.describe('Encabezados: bordes', () => {
  test('H-E4 pulsar el mismo [[#encabezado]] otra vez vuelve a llevar a él', async ({ page }) => {
    await nuevoEspacio(page);
    await ponerCuerpo(page, 'Lecturas', `## Inicio\n\nIr a [[#Final]]\n\n${relleno}\n\n## Final\n\nFin.`);
    await page.reload();
    await abrirPagina(page, 'Lecturas');
    const enlace = page.getByRole('link', { name: '› Final' });
    await enlace.click();
    const fin = page.locator('.editor-notas h2', { hasText: /^Final$/ });
    await expect(fin).toBeInViewport();
    await page.locator('main#contenido').evaluate((m) => m.scrollTo(0, 0));
    await expect(fin).not.toBeInViewport();
    await enlace.click();
    await expect(fin).toBeInViewport();
  });
  test('H-E2 encabezado que no existe: abre la página igual, sin errores', async ({ page }) => {
    await nuevoEspacio(page);
    await ponerCuerpo(page, 'Lecturas', 'Ver [[Proyectos#No existe]]');
    await page.reload();
    await abrirPagina(page, 'Lecturas');
    await page.getByRole('link', { name: /Proyectos › No existe/ }).click();
    await expect(page.getByLabel('Título de la página')).toHaveValue('Proyectos');
  });
  test('H-E1 encabezado con acentos, emoji y mayúsculas distintas', async ({ page }) => {
    await nuevoEspacio(page);
    await ponerCuerpo(page, 'Lecturas', `[[#diseño 🎨 y más]]\n\n${relleno}\n\n## Diseño 🎨 y MÁS`);
    await page.reload();
    await abrirPagina(page, 'Lecturas');
    await page.getByRole('link', { name: /diseño 🎨 y más/ }).click();
    await expect(page.locator('.editor-notas h2', { hasText: 'Diseño 🎨 y MÁS' })).toBeInViewport();
  });
});

test.describe('Pestañas y portadas: bordes', () => {
  test('T-E1 una página que va a la papelera desaparece de las pestañas', async ({ page }) => {
    await nuevoEspacio(page);
    await abrirPagina(page, 'Bienvenida');
    const arbol = page.getByRole('tree', { name: 'Páginas' });
    await arbol.getByText('Lecturas', { exact: true }).click({ modifiers: ['ControlOrMeta'] });
    const barra = page.getByRole('navigation', { name: 'Pestañas' });
    await expect(barra.getByRole('link')).toHaveCount(2);
    await arbol.getByText('Lecturas', { exact: true }).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Mover a la papelera' }).click();
    await expect(barra).toHaveCount(0);
  });
  test('T-E5 Ctrl+clic en un [[enlace]] lo abre en pestaña nueva', async ({ page }) => {
    await nuevoEspacio(page);
    await abrirPagina(page, 'Proyectos');
    await page.locator('.editor-notas').getByRole('link', { name: 'Web personal' }).click({ modifiers: ['ControlOrMeta'] });
    await expect(page.getByLabel('Título de la página')).toHaveValue('Web personal');
    await expect(page.getByRole('navigation', { name: 'Pestañas' }).getByRole('link')).toHaveCount(2);
  });
  test('T-E3 en el móvil no hay barra de pestañas; la portada se puede cambiar sin pasar el ratón @solomovil', async ({ page }) => {
    await nuevoEspacio(page);
    await page.evaluate(() => localStorage.setItem('pestanas', 'x')); // basura en localStorage: no debe romper
    await abrirPagina(page, 'Proyectos');
    await expect(page.getByRole('navigation', { name: 'Pestañas' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Añadir portada' }).click({ force: true });
    await page.getByRole('radio', { name: 'Azul y morado' }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Cambiar portada' })).toBeVisible();
  });
});

test.describe('Relaciones y consultas: bordes', () => {
  test('R-E1 la base destino va a la papelera: la celda lo explica', async ({ page }) => {
    await nuevoEspacio(page);
    await abrirPagina(page, 'Tareas de la web');
    await page.getByRole('button', { name: 'Añadir propiedad' }).click();
    await page.getByLabel('Nombre de la nueva propiedad').fill('Libro');
    await page.getByRole('button', { name: /^Relación/ }).click();
    // crear otra base y apuntar a ella
    await page.getByRole('button', { name: /Tareas de la web \(esta misma\)/ }).click();
    await page.keyboard.press('Escape');
    // mandar a la papelera la base destino (ella misma) no tiene sentido: usamos el cambio de destino por datos
    const tareas = await pagina(page, 'Tareas de la web');
    expect(tareas).toBeTruthy();
    await page.evaluate(() => new Promise<void>((res) => {
      const r = indexedDB.open('notas-hibrida');
      r.onsuccess = () => {
        const st = r.result.transaction('paginas', 'readwrite').objectStore('paginas');
        const g = st.getAll();
        g.onsuccess = () => { const p = g.result.find((x: { titulo: string }) => x.titulo === 'Tareas de la web'); p.base.propiedades = p.base.propiedades.map((d: { tipo: string }) => (d.tipo === 'relacion' ? { ...d, baseDestino: 'NO-EXISTE' } : d)); st.put(p).onsuccess = () => res(); };
      };
    }));
    await page.reload();
    await page.getByRole('row').filter({ has: page.getByRole('button', { name: 'Abrir Publicar', exact: true }) }).getByRole('button', { name: /^Libro/ }).click();
    await expect(page.getByText('La base enlazada ya no existe')).toBeVisible();
  });
  test('B-E1/E8/E4 base-consulta: editar una celda cambia la nota, quitar la etiqueta la saca y los valores desconocidos tienen columna', async ({ page }) => {
    await nuevoEspacio(page);
    await ponerCuerpo(page, 'Lecturas', 'Libros pendientes #leer');
    await page.evaluate(() => new Promise<void>((res) => {
      const r = indexedDB.open('notas-hibrida');
      r.onsuccess = () => {
        const st = r.result.transaction('paginas', 'readwrite').objectStore('paginas');
        const g = st.getAll();
        g.onsuccess = () => { const p = g.result.find((x: { titulo: string }) => x.titulo === 'Lecturas'); p.propiedades = { ...p.propiedades, estado: 'Pausado' }; st.put(p).onsuccess = () => res(); };
      };
    }));
    await page.reload();
    // volver a guardar la nota para que se indexe la etiqueta
    await abrirPagina(page, 'Lecturas');
    await page.locator('.editor-notas [contenteditable="true"]').first().click();
    await page.keyboard.press('End'); await page.keyboard.type(' ');
    await page.keyboard.press('Control+Shift+p');
    await page.getByRole('option', { name: 'Nueva base de datos' }).click();
    await page.getByRole('button', { name: 'Opciones de la vista' }).waitFor();
    await page.getByRole('button', { name: 'Opciones de la vista' }).click();
    await page.getByLabel('Páginas de todo el espacio que…').click();
    await page.getByLabel('tengan la etiqueta').fill('leer');
    await page.getByLabel('tengan la etiqueta').press('Enter');
    await page.keyboard.press('Escape');
    const fila = page.getByRole('row').filter({ has: page.getByRole('button', { name: 'Abrir Lecturas', exact: true }) });
    await expect(fila).toContainText('Pausado');
    // tablero: «Pausado» no es una opción pero tiene su columna
    await page.getByRole('button', { name: 'Añadir vista' }).click();
    await page.getByRole('menuitem', { name: /Tablero/ }).click();
    await expect(page.getByRole('heading', { name: /Pausado/ })).toBeVisible();
    // editar el estado desde la base cambia la nota
    await page.getByRole('tab', { name: 'Tabla' }).click();
    await fila.getByRole('button', { name: /^Estado/ }).click();
    await page.getByRole('button', { name: 'Hecho', exact: true, pressed: false }).click();
    await expect.poll(async () => (await pagina(page, 'Lecturas'))?.propiedades?.estado).toBe('Hecho');
    await page.keyboard.press('Escape');
    // quitar la etiqueta de la nota la saca de la base
    await ponerCuerpo(page, 'Lecturas', 'Libros pendientes');
    await page.reload();
    await abrirPagina(page, 'Lecturas');
    await page.locator('.editor-notas [contenteditable="true"]').first().click();
    await page.keyboard.press('End'); await page.keyboard.type('.');
    await page.goBack();
    await expect(page.getByText('Ninguna página cumple estas condiciones')).toBeVisible();
  });
});
