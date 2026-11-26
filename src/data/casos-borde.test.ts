// replica-test 26-11-2026: casos de borde de los arreglos F1–F7 (cada uno se escribió fallando antes de arreglarlo)
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import * as r from './repo';
import { busqueda } from './search';
import { convertirExportBloques } from './exportBloques';
import { importarBoveda } from './importar';

let esp = '';
beforeEach(async () => { await db.delete(); await db.open(); esp = (await r.crearEspacio('P', false)).id; });

describe('F3-E captura', () => {
  it('F3-E2 dos capturas a la vez (doble clic) no crean dos notas del día', async () => {
    const d = new Date(2026, 10, 26, 10, 0);
    await Promise.all([r.capturar(esp, 'uno', d), r.capturar(esp, 'dos', d)]);
    const diarias = (await db.paginas.where('[espacioId+fechaDiaria]').equals([esp, '2026-11-26']).toArray()).filter((p) => !p.enPapeleraEn);
    expect(diarias).toHaveLength(1);
    expect(diarias[0].cuerpo).toContain('uno');
    expect(diarias[0].cuerpo).toContain('dos');
  });
  it('F3-E3 emoji, acentos y texto muy largo', async () => {
    const largo = 'ñandú 🦤 '.repeat(500);
    const p = await r.capturar(esp, largo, new Date(2026, 10, 26, 7, 1));
    expect(p?.cuerpo).toBe(`- 07:01 ${largo.trim()}\n`);
  });
});

describe('F2-E índice de búsqueda en segundo plano', () => {
  it('F2-E1 editar una página mientras se construye el índice no lo rompe', async () => {
    const ps = [];
    for (let i = 0; i < 300; i++) ps.push(await r.crearPagina({ espacioId: esp, titulo: `Nota ${i}`, cuerpo: `texto ${i}` }));
    busqueda.quitarEspacio?.(esp);
    const construyendo = busqueda.construirPorPartes(esp, await db.paginas.where('espacioId').equals(esp).toArray());
    await r.guardarCuerpo(ps[250].id, 'ornitorrinco'); // llega antes de que el bloque de la 250 se añada
    await expect(construyendo).resolves.toBeUndefined();
    expect(busqueda.buscar(esp, 'ornitorrinco').map((h) => h.id)).toEqual([ps[250].id]);
    expect(busqueda.buscar(esp, 'Nota 299').length).toBeGreaterThan(0);
  });
  it('F2-E2 mientras se construye no cuenta como listo', async () => {
    for (let i = 0; i < 120; i++) await r.crearPagina({ espacioId: esp, titulo: `N ${i}` });
    busqueda.quitarEspacio?.(esp);
    const p = busqueda.construirPorPartes(esp, await db.paginas.where('espacioId').equals(esp).toArray());
    expect(busqueda.listo(esp)).toBe(false);
    await p;
    expect(busqueda.listo(esp)).toBe(true);
  });
});

describe('F4-E export Markdown y CSV', () => {
  const A = 'a'.repeat(32), B = 'b'.repeat(32), C = 'c'.repeat(32), D = 'd'.repeat(32);
  it('F4-E1 dos filas con el mismo título conservan cada una sus propiedades', () => {
    const { archivos } = convertirExportBloques([
      { ruta: `T ${A}.csv`, texto: 'Name,Estado\nRevisar,Hecho\nRevisar,Por hacer\nOtra,Hecho\n' },
      { ruta: `T ${A}/Revisar ${B}.md`, texto: '# Revisar\n\nEstado: Hecho\n\nprimera\n' },
      { ruta: `T ${A}/Revisar ${C}.md`, texto: '# Revisar\n\nEstado: Por hacer\n\nsegunda\n' },
      { ruta: `T ${A}/Otra ${D}.md`, texto: '# Otra\n' },
    ]);
    const r1 = archivos.find((a) => a.ruta === 'T/Revisar.md')!.texto;
    const r2 = archivos.find((a) => a.ruta === 'T/Revisar (2).md')!.texto;
    expect(r1).toMatch(/estado: Hecho/); expect(r1).toContain('primera');
    expect(r2).toMatch(/estado: Por hacer/); expect(r2).toContain('segunda');
  });
  it('F4-E2 CSV solo con cabecera: base vacía, sin romper', async () => {
    const inf = await importarBoveda('x', [{ ruta: `Vacia ${A}.csv`, texto: 'Name,Estado\n' }], []);
    const ps = await db.paginas.where('espacioId').equals(inf.espacioId).toArray();
    expect(ps.find((p) => p.titulo === 'Vacia')?.base).toBeTruthy();
    expect(inf.registros).toBe(0);
  });
  it('F4-E3 solo CSV, sin .md: las filas se crean desde el CSV', async () => {
    const inf = await importarBoveda('x', [{ ruta: `Libros ${A}.csv`, texto: 'Name,Autor,Leído\nRayuela,Cortázar,Yes\nFicciones,Borges,No\n' }], []);
    expect(inf.registros).toBe(2);
    const ps = await db.paginas.where('espacioId').equals(inf.espacioId).toArray();
    expect(ps.find((p) => p.titulo === 'Rayuela')?.propiedades).toMatchObject({ autor: 'Cortázar', leido: true });
  });
  it('F4-E4 enlace roto (a algo que no viene en el export) no rompe y queda como [[título|texto]]', () => {
    const { archivos } = convertirExportBloques([{ ruta: `P ${A}.md`, texto: `# P\n\nver [X](Perdida%20${B}.md)\n` }]);
    expect(archivos[0].texto).toContain('[[Perdida|X]]'); // el texto del enlace era distinto: se conserva como alias
  });
});
