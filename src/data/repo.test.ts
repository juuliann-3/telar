import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import * as r from './repo';
import { busqueda } from './search';

let esp = '';
beforeEach(async () => {
  await db.delete(); await db.open();
  esp = (await r.crearEspacio('Pruebas', false)).id;
  busqueda.construir(esp, []);
});

describe('repo', () => {
  it('crea páginas con orden creciente en la raíz', async () => {
    const a = await r.crearPagina({ espacioId: esp, titulo: 'A' });
    const b = await r.crearPagina({ espacioId: esp, titulo: 'B' });
    expect(b.orden).toBe(a.orden + 1);
  });

  it('indexa enlaces y da backlinks', async () => {
    const a = await r.crearPagina({ espacioId: esp, titulo: 'Ideas sueltas' });
    await r.crearPagina({ espacioId: esp, titulo: 'Web', cuerpo: 'ver [[ideas sueltas]]' });
    const bl = await r.backlinks(a);
    expect(bl.map((x) => x.pagina.titulo)).toEqual(['Web']);
  });

  it('renombrar reescribe los enlaces de otras páginas', async () => {
    const a = await r.crearPagina({ espacioId: esp, titulo: 'Viejo' });
    const b = await r.crearPagina({ espacioId: esp, titulo: 'B', cuerpo: '[[Viejo]] y [[Viejo#x|y]] y `[[Viejo]]`' });
    expect(await r.renombrarPagina(a.id, 'Nuevo')).toBe(1);
    expect((await db.paginas.get(b.id))!.cuerpo).toBe('[[Nuevo]] y [[Nuevo#x|y]] y `[[Viejo]]`');
    expect((await r.backlinks((await db.paginas.get(a.id))!)).length).toBe(1);
  });

  it('mover: impide meter una página dentro de su descendiente y reordena', async () => {
    const a = await r.crearPagina({ espacioId: esp, titulo: 'A' });
    const b = await r.crearPagina({ espacioId: esp, titulo: 'B', padreId: a.id });
    expect(await r.moverPagina(a.id, b.id, 0)).toBe(false);
    const c = await r.crearPagina({ espacioId: esp, titulo: 'C' });
    expect(await r.moverPagina(c.id, a.id, 0)).toBe(true);
    const hijos = (await db.paginas.toArray()).filter((p) => p.padreId === a.id).sort((x, y) => x.orden - y.orden);
    expect(hijos.map((h) => h.titulo)).toEqual(['C', 'B']);
  });

  it('papelera con descendientes y restaurar', async () => {
    const a = await r.crearPagina({ espacioId: esp, titulo: 'A' });
    const b = await r.crearPagina({ espacioId: esp, titulo: 'B', padreId: a.id, cuerpo: '#tag' });
    expect(await r.aPapelera(a.id)).toBe(2);
    expect((await db.etiquetas.toArray()).length).toBe(0);
    await r.restaurar(a.id);
    expect((await db.paginas.get(b.id))!.enPapeleraEn).toBeNull();
    expect((await db.etiquetas.toArray()).map((t) => t.etiqueta)).toEqual(['tag']);
    await r.aPapelera(a.id);
    expect(await r.vaciarPapelera(esp)).toBe(2);
    expect(await db.paginas.count()).toBe(0);
  });

  it('menciones sin enlazar y enlazarlas', async () => {
    const a = await r.crearPagina({ espacioId: esp, titulo: 'Web personal' });
    const b = await r.crearPagina({ espacioId: esp, titulo: 'L', cuerpo: 'Algo de la web personal aquí' });
    expect((await r.menciones(a)).map((m) => m.pagina.id)).toEqual([b.id]);
    await r.enlazarMencion(b.id, 'Web personal');
    expect((await db.paginas.get(b.id))!.cuerpo).toBe('Algo de la [[web personal]] aquí');
    expect((await r.menciones(a)).length).toBe(0);
  });

  it('rutas siguen el árbol y evitan duplicados', async () => {
    const a = await r.crearPagina({ espacioId: esp, titulo: 'Proyecto' });
    await r.crearPagina({ espacioId: esp, titulo: 'Ideas', padreId: a.id });
    await r.crearPagina({ espacioId: esp, titulo: 'ideas', padreId: a.id });
    await r.crearPagina({ espacioId: esp, titulo: 'Reunión', esPlantilla: true });
    await r.crearPagina({ espacioId: esp, titulo: '2026-11-25', fechaDiaria: '2026-11-25' });
    const files = (await r.archivosEspacio(esp)).map((f) => f.ruta.replace(`espacios/${esp}/`, '')).sort();
    expect(files).toEqual(['Proyecto.md', 'Proyecto/Ideas.md', 'Proyecto/ideas (2).md', '_diario/2026-11-25.md', '_plantillas/Reunión.md', 'espacio.json']);
  });

  it('plantilla con variables y búsqueda sin tildes', async () => {
    const t = await r.crearPagina({ espacioId: esp, titulo: 'T', esPlantilla: true, cuerpo: '# {{titulo}} el {{fecha}}' });
    const p = await r.crearPagina({ espacioId: esp, titulo: 'Canción', plantillaId: t.id });
    expect(p.cuerpo).toMatch(/^# Canción el \d{4}-\d{2}-\d{2}$/);
    expect(busqueda.buscar(esp, 'cancion').map((x) => x.id)).toContain(p.id);
  });

  it('nota diaria única por fecha', async () => {
    const a = await r.abrirDiaria(esp, '2026-11-25');
    const b = await r.abrirDiaria(esp, '2026-11-25');
    expect(a.id).toBe(b.id);
  });
});

describe('datos de ejemplo', () => {
  it('los enlaces del ejemplo están indexados (incluida la base incrustada)', async () => {
    const e = await r.crearEspacio('Ej', true);
    const ps = await db.paginas.where('espacioId').equals(e.id).toArray();
    const tareas = ps.find((p) => p.titulo === 'Tareas de la web')!;
    expect((await r.backlinks(tareas)).map((b) => b.pagina.titulo)).toEqual(['Web personal']);
    // el índice coincide con reindexar desde cero
    const antes = (await db.enlaces.toArray()).length;
    await r.reindexarEspacio(e.id);
    expect((await db.enlaces.toArray()).length).toBe(antes);
  });
});

describe('F3 captura rápida', () => {
  it('añade líneas con hora a la nota del día, sin pisar lo que había', async () => {
    const d1 = new Date(2026, 10, 26, 9, 5);
    const p = await r.capturar(esp, 'comprar pan', d1);
    expect(p?.fechaDiaria).toBe('2026-11-26');
    expect(p?.cuerpo).toBe('- 09:05 comprar pan\n');
    const p2 = await r.capturar(esp, 'idea larga\nsegunda línea', new Date(2026, 10, 26, 18, 30));
    expect(p2?.id).toBe(p?.id);
    expect(p2?.cuerpo).toBe('- 09:05 comprar pan\n- 18:30 idea larga\n  segunda línea\n');
    expect(await r.capturar(esp, '   ')).toBeNull();
  });
  it('recuerda el último espacio', async () => {
    const otro = (await r.crearEspacio('Otro', false)).id;
    await r.recordarEspacio(otro);
    expect(await r.espacioPorDefecto()).toBe(otro);
  });
});

describe('portada', () => {
  it('se guarda en el frontmatter y no aparece como propiedad', async () => {
    const p = await r.crearPagina({ espacioId: esp, titulo: 'Con portada' });
    await r.actualizarPagina(p.id, { portada: 'degradado-3' });
    const f = (await r.archivosEspacio(esp)).find((x) => x.ruta.endsWith('/Con portada.md'))!;
    expect(f.texto).toMatch(/^portada: degradado-3$/m);
    expect((await db.paginas.get(p.id))!.propiedades).not.toHaveProperty('portada');
  });
});
