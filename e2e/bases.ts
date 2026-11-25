import { chromium } from 'playwright';
const OUT = '/home/claude/app-notas-hibrida/replica/clone-screens';
const errs: string[] = [];
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
const log = console.log;
await p.goto('http://localhost:4173/');
await p.click('button:has-text("Crear espacio")'); await p.waitForSelector('text=Recientes');
const esp = p.url().split('#/w/')[1].split('/')[0];
// abrir Web personal: base en línea
await p.locator('[role=treeitem]', { hasText: 'Proyectos' }).locator('button[aria-label="Desplegar"]').first().click();
await p.click('[role=tree] >> text=Web personal');
await p.waitForSelector('.base-view table', { timeout: 10000 });
await p.waitForTimeout(500);
log('filas en base en línea:', await p.locator('.base-view tbody tr').count() - 1);
await p.screenshot({ path: `${OUT}/S04-base-en-linea.png`, fullPage: false });
// abrir la base a pantalla completa
await p.click('.base-view a:has-text("Tareas de la web")');
await p.waitForSelector('textarea[aria-label="Título de la página"]');
await p.waitForTimeout(600);
await p.screenshot({ path: `${OUT}/S11.png` });
// editar celda Estado de la fila "Publicar" -> En curso
const fila = p.locator('tbody tr', { hasText: 'Publicar' });
await fila.locator('button[aria-label^="Estado"]').click();
await p.click('[role=option]:has-text("En curso") button >> nth=0');
await p.waitForTimeout(300);
log('estado Publicar:', await fila.locator('button[aria-label^="Estado"]').textContent());
// número inválido y válido
await fila.locator('button[aria-label^="Horas"]').click();
await p.keyboard.type('abc'); await p.keyboard.press('Enter');
log('error número:', await p.locator('text=Escribe un número').count());
await p.keyboard.press('Control+a'); await p.keyboard.type('3,5'); await p.keyboard.press('Enter');
await p.waitForTimeout(300);
log('horas Publicar:', await fila.locator('button[aria-label^="Horas"]').textContent());
// añadir propiedad
await p.click('button[aria-label="Añadir propiedad"]');
await p.fill('input[aria-label="Nombre de la nueva propiedad"]', 'Prioridad');
await p.click('[role=dialog] button:has-text("Selección") >> nth=0');
await p.keyboard.press('Escape');
await p.waitForTimeout(300);
log('columnas:', await p.locator('thead th').allTextContents());
// filtro: Estado no es Hecho
await p.click('button:has-text("Filtrar")');
await p.click('button:has-text("Añadir filtro")');
await p.selectOption('select[aria-label="Condición"]', 'no_es');
await p.selectOption('select[aria-label="Valor"]', 'Hecho');
await p.keyboard.press('Escape');
await p.waitForTimeout(300);
log('filas con filtro:', await p.locator('tbody tr').count() - 1);
// ordenar por fecha desc
await p.click('button:has-text("Ordenar")'); await p.click('button:has-text("Añadir orden")');
await p.selectOption('select[aria-label="Propiedad"] >> nth=0', 'fecha'); await p.selectOption('select[aria-label="Dirección"]', 'desc');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
log('orden:', (await p.locator('tbody tr td:first-child').allTextContents()).filter(Boolean));
await p.screenshot({ path: `${OUT}/S11-filtrada.png` });
// abrir registro en panel (S15)
await p.click('tbody >> text=Diseñar la portada');
await p.waitForSelector('input[aria-label="Título del registro"]');
await p.waitForTimeout(600);
await p.screenshot({ path: `${OUT}/S15.png` });
await p.keyboard.press('Escape');
// tablero
await p.click('[role=tab]:has-text("Tablero")'); await p.waitForTimeout(400);
await p.screenshot({ path: `${OUT}/S12.png` });
const card = p.locator('section[aria-label="Columna En curso"] button', { hasText: 'Diseñar la portada' });
await card.dragTo(p.locator('section[aria-label="Columna Por hacer"]'));
await p.waitForTimeout(500);
log('tras arrastrar, Por hacer contiene:', await p.locator('section[aria-label="Columna Por hacer"]').textContent());
// calendario de la base
await p.click('[role=tab]:has-text("Calendario")'); await p.waitForTimeout(500);
await p.screenshot({ path: `${OUT}/S13.png` });
// nueva vista galería y lista
await p.click('button[aria-label="Añadir vista"]'); await p.click('[role=menuitem]:has-text("Galería")'); await p.waitForTimeout(400);
await p.screenshot({ path: `${OUT}/S14.png` });
// calendario global
await p.goto(`http://localhost:4173/#/w/${esp}/calendario`); await p.waitForTimeout(800);
log('eventos en calendario global:', await p.locator('[role=gridcell] button[draggable]').count());
await p.screenshot({ path: `${OUT}/S17.png` });
// nota diaria desde el calendario y navegación
const hoy = new Date().getDate();
await p.click(`button[aria-label="Abrir nota del ${hoy}"]`); await p.waitForTimeout(700);
log('titulo diaria:', await p.inputValue('textarea[aria-label="Título de la página"]'));
await p.click('button[aria-label="Día siguiente"]'); await p.waitForTimeout(700);
log('dia siguiente:', await p.inputValue('textarea[aria-label="Título de la página"]'));
await p.screenshot({ path: `${OUT}/S18.png` });
// crear base nueva desde el menú /
await p.click('[role=tree] >> text=Bienvenida'); await p.waitForTimeout(700);
await p.click('.editor-notas [data-content-type="callout"]'); await p.keyboard.press('End'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
await p.keyboard.type('/base'); await p.waitForTimeout(400); await p.keyboard.press('Enter');
await p.waitForTimeout(1500);
log('base nueva en línea:', await p.locator('.base-view').count());
const md = await p.evaluate(async () => new Promise((res) => { const r = indexedDB.open('notas-hibrida'); r.onsuccess = () => { const g = r.result.transaction('paginas').objectStore('paginas').getAll(); g.onsuccess = () => res(g.result.find((x: { titulo: string }) => x.titulo === 'Bienvenida').cuerpo.slice(-60)); }; }));
log('md fin Bienvenida:', JSON.stringify(md));
// móvil
await p.setViewportSize({ width: 390, height: 844 });
await p.goto(`http://localhost:4173/#/w/${esp}/calendario`); await p.waitForTimeout(800);
await p.screenshot({ path: `${OUT}/S17-movil.png` });
const tid = await p.evaluate(async () => new Promise((res) => { const r = indexedDB.open('notas-hibrida'); r.onsuccess = () => { const g = r.result.transaction('paginas').objectStore('paginas').getAll(); g.onsuccess = () => res(g.result.find((x: { titulo: string }) => x.titulo === 'Tareas de la web').id); }; }));
await p.goto(`http://localhost:4173/#/w/${esp}/p/${tid}`); await p.waitForTimeout(800);
await p.screenshot({ path: `${OUT}/S11-movil.png` });
log('ERRORES:', JSON.stringify(errs));
await b.close();
