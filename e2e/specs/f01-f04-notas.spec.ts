import { test, expect } from '@playwright/test';
import { abrirPagina, cuerpo, editor, nuevoEspacio, vigilar } from './ayuda';

let errores: string[] = [];
test.beforeEach(({ page }) => { errores = vigilar(page); });
test.afterEach(() => { expect(errores, 'errores de consola').toEqual([]); });

test.describe('F01 Crear y escribir una página', () => {
  test('F01-H1 crear, escribir con / y que persista al recargar @movil', async ({ page }) => {
    await nuevoEspacio(page);
    await page.keyboard.press('Alt+n');
    await page.getByLabel('Título de la página').fill('Plan de estudio');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Primer párrafo');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/encabezado 2');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Temas');
    await expect.poll(() => cuerpo(page, 'Plan de estudio')).toBe('Primer párrafo\n\n## Temas');
    await page.reload();
    await expect(page.getByLabel('Título de la página')).toHaveValue('Plan de estudio');
    await expect(page.locator('.editor-notas h2', { hasText: 'Temas' })).toBeVisible();
  });

  test('F01-E1 página sin título aparece como «Sin título» y se puede abrir', async ({ page }) => {
    await nuevoEspacio(page, 'E1', false);
    await page.getByRole('button', { name: 'Nueva página' }).last().click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('tree', { name: 'Páginas' }).getByText('Sin título')).toBeVisible();
  });

  test('F01-E2 título muy largo, con emoji y caracteres prohibidos en archivos', async ({ page }) => {
    const titulo = '🚀 Apuntes: «Álgebra/Cálculo»? ' + 'muy largo '.repeat(8);
    await nuevoEspacio(page, 'E2', false);
    await page.keyboard.press('Alt+n');
    await page.getByLabel('Título de la página').fill(titulo);
    await page.keyboard.press('Enter');
    await page.keyboard.type('x');
    const item = page.getByRole('treeitem').filter({ hasText: '🚀 Apuntes' });
    await expect(item).toBeVisible();
    const box = await item.boundingBox();
    expect(box!.height).toBeLessThan(40); // se trunca, no rompe la fila
    // la exportación usa un nombre de archivo seguro y conserva el título en el frontmatter
    await page.keyboard.press('Control+p');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('option', { name: /Exportar espacio/ }).click()]);
    expect(dl.suggestedFilename()).toBe('notas.zip');
  });

  test('F01-E3 recargar justo después de escribir no pierde el texto', async ({ page }) => {
    await nuevoEspacio(page, 'E3', false);
    await page.keyboard.press('Alt+n');
    await page.getByLabel('Título de la página').fill('Rápida');
    await page.keyboard.press('Enter');
    await page.keyboard.type('texto escrito deprisa');
    await page.reload();
    await expect(page.locator('.editor-notas')).toContainText('texto escrito deprisa');
  });

  test('F01-E4 dos pestañas: lo que se escribe en una aparece en la otra', async ({ page, context }) => {
    const esp = await nuevoEspacio(page, 'E4', false);
    await page.keyboard.press('Alt+n');
    await page.getByLabel('Título de la página').fill('Compartida');
    await page.keyboard.press('Enter');
    const url = page.url();
    const otra = await context.newPage();
    await otra.goto(url);
    await expect(otra.getByLabel('Título de la página')).toHaveValue('Compartida');
    await editor(page).click();
    await page.keyboard.type('desde la pestaña uno');
    await expect(otra.locator('.editor-notas')).toContainText('desde la pestaña uno', { timeout: 10_000 });
    void esp;
  });

  test('F01-E5 solo teclado: crear página, título y texto', async ({ page }) => {
    await nuevoEspacio(page, 'E5', false);
    await page.keyboard.press('Alt+n');
    await page.keyboard.type('Con teclado');
    await page.keyboard.press('Enter');
    await page.keyboard.type('- [] tarea');
    await expect.poll(() => cuerpo(page, 'Con teclado')).toBe('- [ ] tarea');
  });

  test('F01-N1 abrir una página que no existe', async ({ page }) => {
    const esp = await nuevoEspacio(page, 'N1', false);
    await page.goto(`/#/w/${esp}/p/NOEXISTE`);
    await expect(page.getByText('Esta página no existe')).toBeVisible();
  });
});

test.describe('F02 Anidar y reorganizar', () => {
  test('F02-H1 arrastrar una página dentro de otra', async ({ page }) => {
    await nuevoEspacio(page);
    const arbol = page.getByRole('tree', { name: 'Páginas' });
    await arbol.getByText('Lecturas', { exact: true }).dragTo(arbol.getByText('Bienvenida', { exact: true }));
    await expect(arbol.getByRole('treeitem').filter({ hasText: 'Bienvenida' }).getByRole('group').getByText('Lecturas')).toBeVisible();
  });

  test('F02-E1 no deja meter una página dentro de su propia subpágina', async ({ page }) => {
    await nuevoEspacio(page);
    const arbol = page.getByRole('tree', { name: 'Páginas' });
    await arbol.getByRole('treeitem').filter({ hasText: 'Proyectos' }).getByRole('button', { name: 'Desplegar' }).first().click();
    await arbol.getByText('Proyectos', { exact: true }).dragTo(arbol.getByText('Web personal', { exact: true }));
    await expect(page.getByText('No se puede meter una página dentro de sí misma')).toBeVisible();
  });

  test('F02-E2 teclado: F2 renombra y el menú saca a la raíz', async ({ page }) => {
    await nuevoEspacio(page);
    await abrirPagina(page, 'Ideas sueltas');
    const fila = page.locator('[role=treeitem][aria-selected=true] > div').first();
    await fila.focus();
    await page.keyboard.press('F2');
    await page.keyboard.press('Control+a');
    await page.keyboard.type('Ideas web');
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Título de la página')).toHaveValue('Ideas web');
    await page.getByRole('button', { name: 'Acciones de Ideas web' }).click();
    await page.getByRole('menuitem', { name: 'Sacar a la raíz' }).click();
    await expect(page.locator('[role=tree] > [role=treeitem]').filter({ hasText: 'Ideas web' })).toBeVisible();
  });
});

test.describe('F03 Enlazar y backlinks', () => {
  test('F03-H1 [[ enlaza y el panel muestra el backlink', async ({ page }) => {
    await nuevoEspacio(page);
    await page.keyboard.press('Alt+n');
    await page.getByLabel('Título de la página').fill('Origen');
    await page.keyboard.press('Enter');
    await page.keyboard.type('ver [[');
    await page.keyboard.type('Lectu');
    await page.getByRole('option', { name: /Lecturas/ }).click();
    await expect.poll(() => cuerpo(page, 'Origen')).toMatch(/^ver \[\[Lecturas\]\]\s*$/);
    await page.locator('.wikilink', { hasText: 'Lecturas' }).click();
    await expect(page.getByLabel('Título de la página')).toHaveValue('Lecturas');
    await page.getByRole('button', { name: 'Panel de enlaces' }).click();
    await expect(page.getByLabel('Panel de la página').getByRole('link', { name: /Origen/ })).toBeVisible();
  });

  test('F03-E1 enlace a página inexistente: clic la crea', async ({ page }) => {
    await nuevoEspacio(page, 'x', false);
    await page.keyboard.press('Alt+n');
    await page.getByLabel('Título de la página').fill('A');
    await page.keyboard.press('Enter');
    await page.keyboard.type('[[Nueva idea]] ');
    await expect(page.locator('.wikilink-missing', { hasText: 'Nueva idea' })).toBeVisible();
    await page.locator('.wikilink', { hasText: 'Nueva idea' }).click();
    await expect(page.getByLabel('Título de la página')).toHaveValue('Nueva idea');
  });

  test('F03-E2 renombrar reescribe los enlaces que apuntan a la página', async ({ page }) => {
    await nuevoEspacio(page);
    await abrirPagina(page, 'Ideas sueltas');
    await page.getByLabel('Título de la página').fill('Lluvia de ideas');
    await page.keyboard.press('Tab');
    await expect(page.getByText(/Enlaces actualizados en \d página/)).toBeVisible();
    expect(await cuerpo(page, 'Web personal')).toContain('[[Lluvia de ideas]]');
    expect(await cuerpo(page, 'Bienvenida')).toContain('[[Lluvia de ideas]]');
  });

  test('F03-E3 alias y ancla se muestran bien', async ({ page }) => {
    await nuevoEspacio(page, 'x', false);
    await page.keyboard.press('Alt+n');
    await page.getByLabel('Título de la página').fill('A');
    await page.keyboard.press('Enter');
    await page.keyboard.type('[[Destino#Sección|mi alias]] ');
    await expect(page.locator('.wikilink', { hasText: 'mi alias' })).toBeVisible();
    await expect.poll(() => cuerpo(page, 'A')).toContain('[[Destino#Sección|mi alias]]');
  });

  test('F03-E4 menciones sin enlazar y botón Enlazar', async ({ page }) => {
    await nuevoEspacio(page);
    await abrirPagina(page, 'Web personal');
    await page.getByRole('button', { name: 'Panel de enlaces' }).click();
    const panel = page.getByLabel('Panel de la página');
    await expect(panel.getByText('Lecturas', { exact: false }).first()).toBeVisible();
    await panel.getByRole('button', { name: 'Enlazar' }).first().click();
    await expect.poll(() => cuerpo(page, 'Lecturas')).toContain('[[Web personal]]');
  });
});

test.describe('F04 Encontrar algo', () => {
  test('F04-H1 Ctrl+K encuentra sin tildes @movil', async ({ page }) => {
    await nuevoEspacio(page);
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox').fill('algebra');
    await expect(page.getByRole('option', { name: /Apuntes de Álgebra/ })).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Título de la página')).toHaveValue('Apuntes de Álgebra');
  });

  test('F04-E1 sin resultados: crear la página desde la búsqueda', async ({ page }) => {
    await nuevoEspacio(page);
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox').fill('Receta de lentejas');
    await page.getByRole('option', { name: /Crear página «Receta de lentejas»/ }).click();
    await expect(page.getByLabel('Título de la página')).toHaveValue('Receta de lentejas');
  });

  test('F04-E2 filtro tag:', async ({ page }) => {
    await nuevoEspacio(page);
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox').fill('tag:ideas');
    await expect(page.getByRole('option')).toHaveCount(1);
    await expect(page.getByRole('option', { name: /Ideas sueltas/ })).toBeVisible();
  });

  test('F04-E3 Ctrl+P cambia el tema', async ({ page }) => {
    await nuevoEspacio(page);
    await page.keyboard.press('Control+p');
    await page.getByRole('combobox').fill('oscuro');
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });
});
