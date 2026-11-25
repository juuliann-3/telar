import { test, expect } from '@playwright/test';
import { abrirPagina, nuevoEspacio, pagina, vigilar } from './ayuda';

let errores: string[] = [];
test.beforeEach(({ page }) => { errores = vigilar(page); });
test.afterEach(() => { expect(errores, 'errores de consola').toEqual([]); });

test.describe('F10 vista semana', () => {
  test('F10-E4 semana: conmutar, navegar y arrastrar cambia la fecha @movil', async ({ page }) => {
    const esp = await nuevoEspacio(page);
    await page.goto(`/#/w/${esp}/calendario`);
    await page.getByRole('radio', { name: 'Semana' }).click();
    await expect(page.getByRole('heading', { name: /\d+ (de \w+ )?– \d+ de \w+ de \d{4}/ })).toBeVisible();
    const antes = (await pagina(page, 'Diseñar la portada'))!.propiedades as { fecha: string };
    // ir a la semana de la tarea
    for (let i = 0; i < 3 && !(await page.getByRole('gridcell').getByRole('button', { name: /Diseñar la portada/ }).isVisible()); i++) await page.getByRole('button', { name: 'Semana siguiente' }).click();
    await expect(page.getByRole('gridcell').getByRole('button', { name: /Diseñar la portada/ })).toBeVisible();
    if ((page.viewportSize()?.width ?? 0) >= 640) {
      const d = new Date(antes.fecha + 'T00:00:00'); const otro = new Date(d); otro.setDate(d.getDate() + (d.getDay() === 0 ? -1 : 1));
      const nombre = otro.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
      await page.getByRole('gridcell').getByRole('button', { name: /Diseñar la portada/ }).dragTo(page.getByRole('gridcell', { name: nombre }));
      await expect.poll(async () => ((await pagina(page, 'Diseñar la portada'))!.propiedades as { fecha: string }).fecha).not.toBe(antes.fecha);
    }
    await page.reload();
    await expect(page.getByRole('radio', { name: 'Semana' })).toHaveAttribute('aria-checked', 'true'); // se recuerda
  });
});

test.describe('F02 mover sin ratón', () => {
  test('F02-E4 «Mover a…» con buscador', async ({ page }) => {
    await nuevoEspacio(page);
    await page.getByRole('tree', { name: 'Páginas' }).getByText('Lecturas').click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Mover a…' }).click();
    await page.getByRole('combobox').fill('bienv');
    await page.keyboard.press('Enter');
    await expect(page.getByText('Movida a «Bienvenida»')).toBeVisible();
    expect((await pagina(page, 'Lecturas'))!.padreId).toBe((await pagina(page, 'Bienvenida'))!.id);
  });

  test('F02-E5 Alt+↓ reordena con teclado', async ({ page }) => {
    await nuevoEspacio(page);
    await abrirPagina(page, 'Bienvenida');
    await page.locator('[role=treeitem][aria-selected=true] > div').first().focus();
    await page.keyboard.press('Alt+ArrowDown');
    await expect.poll(async () => (await page.locator('[role=tree] > [role=treeitem]').allTextContents()).map((t) => t.trim()).slice(0, 2).join('|')).toMatch(/Proyectos.*\|.*Bienvenida/);
  });

  test('F02-E3 arrastrar con el asa táctil @solomovil', async ({ page }) => {
    await nuevoEspacio(page);
    await page.getByRole('button', { name: 'Abrir barra lateral' }).click();
    const arbol = page.getByRole('tree', { name: 'Páginas' });
    const asa = arbol.getByRole('treeitem').filter({ hasText: 'Lecturas' }).locator('[data-asa]');
    const destino = await arbol.getByText('Bienvenida', { exact: true }).boundingBox();
    const a = await asa.boundingBox();
    await page.mouse.move(a!.x + a!.width / 2, a!.y + a!.height / 2);
    await page.mouse.down();
    await page.mouse.move(destino!.x + 20, destino!.y + destino!.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await pagina(page, 'Lecturas'))!.padreId).toBe((await pagina(page, 'Bienvenida'))!.id);
  });
});

test.describe('F05 grafo', () => {
  test('F05-H1 grafo global, lista accesible y filtros @movil', async ({ page }) => {
    const esp = await nuevoEspacio(page);
    await page.goto(`/#/w/${esp}/grafo`);
    await expect(page.getByRole('img', { name: /Grafo con \d+ páginas/ })).toBeVisible();
    await expect(page.getByText(/\d+ páginas · \d+ enlaces/)).toBeVisible();
    await page.getByRole('button', { name: 'Ver como lista' }).click();
    await expect(page.getByRole('list', { name: 'Páginas y sus enlaces' }).getByRole('link', { name: /Web personal/ })).toBeVisible();
    await page.getByLabel('Enlaces a páginas que no existen').click();
    await page.getByRole('list', { name: 'Páginas y sus enlaces' }).getByRole('link', { name: /Web personal/ }).click();
    await expect(page.getByLabel('Título de la página')).toHaveValue('Web personal');
  });

  test('F05-H2 clic en un nodo abre la página', async ({ page }) => {
    const esp = await nuevoEspacio(page);
    await page.goto(`/#/w/${esp}/grafo`);
    const lienzo = page.getByRole('img', { name: /Grafo con/ });
    await page.waitForTimeout(2500); // que la simulación se asiente
    const box = (await lienzo.boundingBox())!;
    // buscar un píxel de nodo: barrer hasta que el cursor cambie a «pointer»
    let abierto = false;
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    for (let y = cy - 150; y < cy + 150 && !abierto; y += 10) {
      for (let x = cx - 150; x < cx + 150 && !abierto; x += 10) {
        await page.mouse.move(x, y);
        if (await lienzo.evaluate((el) => (el as HTMLElement).style.cursor === 'pointer')) { await page.mouse.down(); await page.mouse.up(); abierto = true; }
      }
    }
    expect(abierto).toBe(true);
    await expect(page.getByLabel('Título de la página')).not.toHaveValue('');
  });

  test('F05-E1 grafo local en el panel', async ({ page }) => {
    await nuevoEspacio(page);
    await abrirPagina(page, 'Web personal');
    await page.getByRole('button', { name: 'Panel de enlaces' }).click();
    await page.getByRole('tab', { name: 'Grafo' }).click();
    await expect(page.getByRole('img', { name: /Grafo local de «Web personal»/ })).toBeVisible();
    await page.getByRole('radio', { name: '2 saltos' }).click();
  });
});

test.describe('F15 importar', () => {
  test('F15-E1 importar una carpeta de Obsidian', async ({ page }) => {
    await page.goto('/#/ajustes');
    const fs = await import('node:fs'); const os = await import('node:os'); const path = await import('node:path');
    const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'boveda-')), 'Mi boveda'); // (Playwright se cuelga subiendo carpetas con tildes en la ruta)
    fs.mkdirSync(path.join(dir, '.obsidian'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'Inicio.md'), '---\ntags: [hub]\n---\nVer [[Proyecto]]');
    fs.writeFileSync(path.join(dir, 'Proyecto.md'), 'Hola desde Obsidian');
    fs.writeFileSync(path.join(dir, 'foto.png'), Buffer.from([137, 80]));
    fs.writeFileSync(path.join(dir, '.obsidian', 'app.json'), '{}');
    await page.getByLabel('Carpeta para importar').setInputFiles(dir);
    await expect(page.getByRole('dialog', { name: 'Importación terminada' })).toBeVisible();
    await expect(page.getByText(/2.*notas importadas/)).toBeVisible();
    await expect(page.getByText(/1 archivo\(s\) que no son notas/)).toBeVisible();
    await page.getByRole('button', { name: 'Abrir el espacio' }).click();
    await abrirPagina(page, 'Proyecto');
    await page.getByRole('button', { name: 'Panel de enlaces' }).click();
    await expect(page.getByLabel('Panel de la página').getByRole('link', { name: /Inicio/ })).toBeVisible();
  });

  test('F15-E2 importar el .zip exportado por la app', async ({ page }) => {
    const esp = await nuevoEspacio(page);
    await page.goto(`/#/w/${esp}/ajustes`);
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Exportar a \.zip/ }).click()]);
    await page.getByLabel('Archivo .zip para importar').setInputFiles((await dl.path())!);
    await expect(page.getByText(/notas importadas/)).toBeVisible();
    await page.getByRole('button', { name: 'Abrir el espacio' }).click();
    await abrirPagina(page, 'Tareas de la web');
    await expect(page.getByRole('row').filter({ hasText: 'Publicar' })).toBeVisible();
  });
});

test.describe('F06 agrupar y resúmenes', () => {
  test('F06-E4 agrupar filas por Estado, plegar un grupo y sumar Horas', async ({ page }) => {
    await nuevoEspacio(page);
    await abrirPagina(page, 'Tareas de la web');
    await page.getByRole('button', { name: 'Opciones de la vista' }).click();
    await page.getByLabel('Agrupar filas por').selectOption({ label: 'Estado' });
    await page.keyboard.press('Escape');
    const grupo = page.getByRole('button', { name: /^Por hacer/ });
    await expect(grupo).toHaveAttribute('aria-expanded', 'true');
    await grupo.click();
    await expect(page.getByRole('row').filter({ hasText: 'Publicar' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Calcular resumen de Horas' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Suma' }).click();
    await expect(page.getByRole('button', { name: /^Suma de Horas: 7/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Recuento de Título: 4/ })).toBeVisible();
  });
});
