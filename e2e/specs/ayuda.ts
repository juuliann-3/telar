// Utilidades comunes de los specs: espacio nuevo con ejemplos, vigilancia de errores y escaneo de accesibilidad.
import { expect, type Page, type TestInfo } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/** Falla el test si hay errores de consola o respuestas 5xx (se ignoran las respuestas simuladas de GitHub). */
export function vigilar(page: Page) {
  const errores: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource: (the server responded with a status of (401|404|409|422)|net::ERR_INTERNET_DISCONNECTED)/.test(m.text())) errores.push(m.text()); });
  page.on('pageerror', (e) => errores.push('pageerror: ' + e.message));
  page.on('response', (r) => { if (r.status() >= 500) errores.push(`${r.status()} ${r.url()}`); });
  return errores;
}

export async function nuevoEspacio(page: Page, nombre = 'Mis notas', ejemplos = true): Promise<string> {
  await page.goto('/');
  await page.getByLabel('Nombre').fill(nombre);
  const casilla = page.getByLabel(/Incluir páginas de ejemplo/);
  if (ejemplos) await casilla.check(); else await casilla.uncheck();
  await page.getByRole('button', { name: 'Crear espacio' }).click();
  await expect(page.getByRole('heading', { name: /Recientes/ })).toBeVisible();
  return page.url().split('#/w/')[1].split('/')[0];
}

export async function abrirPagina(page: Page, titulo: string) {
  const arbol = page.getByRole('tree', { name: 'Páginas' });
  const abrirBarra = page.getByRole('button', { name: 'Abrir barra lateral' });
  await expect(arbol.or(abrirBarra).first()).toBeVisible(); // esperar a que la pantalla esté dibujada
  if (!(await arbol.isVisible())) await abrirBarra.click();
  // desplegar antepasados si hace falta
  for (let i = 0; i < 4 && !(await arbol.getByText(titulo, { exact: true }).isVisible()); i++) {
    const cerrados = arbol.getByRole('button', { name: 'Desplegar' });
    if (!(await cerrados.count())) break;
    for (const b of await cerrados.all()) if (await b.isVisible()) await b.click();
  }
  await arbol.getByText(titulo, { exact: true }).click();
  await expect(page.getByLabel('Título de la página')).toHaveValue(titulo);
}

/** Cuerpo Markdown guardado de una página (leído de IndexedDB). */
export async function cuerpo(page: Page, titulo: string): Promise<string | undefined> {
  return page.evaluate((t) => new Promise<string | undefined>((res) => {
    const r = indexedDB.open('notas-hibrida');
    r.onsuccess = () => { const g = r.result.transaction('paginas').objectStore('paginas').getAll(); g.onsuccess = () => res(g.result.find((x: { titulo: string }) => x.titulo === t)?.cuerpo); };
  }), titulo);
}

export async function pagina(page: Page, titulo: string): Promise<Record<string, unknown> | undefined> {
  return page.evaluate((t) => new Promise<Record<string, unknown> | undefined>((res) => {
    const r = indexedDB.open('notas-hibrida');
    r.onsuccess = () => { const g = r.result.transaction('paginas').objectStore('paginas').getAll(); g.onsuccess = () => res(g.result.find((x: { titulo: string }) => x.titulo === t)); };
  }), titulo);
}

/** Escaneo axe (WCAG 2.1 A/AA). Devuelve las violaciones para poder adjuntarlas. */
export async function axe(page: Page, info: TestInfo, nombre: string) {
  // Excluido a propósito y anotado en bugs.md (BUG-005, abierto): las casillas de las listas de tareas de BlockNote no tienen etiqueta.
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('[data-content-type="checkListItem"] input[type="checkbox"]').analyze();
  const resumen = r.violations.map((v) => ({ id: v.id, impacto: v.impact, nodos: v.nodes.length, ejemplo: v.nodes[0]?.target.join(' '), ayuda: v.help }));
  await info.attach(`axe-${nombre}`, { body: JSON.stringify(resumen, null, 2), contentType: 'application/json' });
  return resumen;
}

export const editor = (page: Page) => page.locator('.editor-notas [contenteditable="true"]').first();
