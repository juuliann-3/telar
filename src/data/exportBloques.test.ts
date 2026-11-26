import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { importarBoveda } from './importar';
import { aFechaISO, convertirExportBloques, esExportBloques, inferirTipo, leerCsv } from './exportBloques';

// Export de muestra con la estructura documentada del formato «Markdown & CSV» (ids de 32 hex en los nombres).
const A = 'a'.repeat(32), B = 'b'.repeat(32), C = 'c'.repeat(32), D = 'd'.repeat(32), E = 'e'.repeat(32), F = 'f'.repeat(32), G = '1'.repeat(32), H = '2'.repeat(32);
const muestra = () => [
  { ruta: `Export/Proyectos ${A}.md`, texto: `# Proyectos\n\nMis proyectos. Ver [Tareas](Proyectos%20${A}/Tareas%20${B}.csv) y [la web](Proyectos%20${A}/Web%20personal%20${C}.md).\n\n![foto](Proyectos%20${A}/foto.png)\n` },
  { ruta: `Export/Proyectos ${A}/Web personal ${C}.md`, texto: `# Web personal\n\nNotas de la web. Vuelve a [Proyectos](../Proyectos%20${A}.md).\n` },
  { ruta: `Export/Proyectos ${A}/Tareas ${B}.csv`, texto: '﻿Name,Estado,Fecha,Horas,Hecho,Etiquetas,Enlace\nElegir dominio,Hecho,"November 22, 2026",1,Yes,"web, diseño",https://ejemplo.com\nDiseñar la portada,En curso,"November 27, 2026 → November 29, 2026",4,No,diseño,\n"Escribir ""Sobre mí""",Por hacer,2026/11/30,2,No,"web, texto",\n' },
  { ruta: `Export/Proyectos ${A}/Tareas ${B}_all.csv`, texto: '﻿Name,Estado,Fecha,Horas,Hecho,Etiquetas,Enlace\nElegir dominio,Hecho,"November 22, 2026",1,Yes,"web, diseño",https://ejemplo.com\nDiseñar la portada,En curso,"November 27, 2026 → November 29, 2026",4,No,diseño,\n"Escribir ""Sobre mí""",Por hacer,2026/11/30,2,No,"web, texto",\nPublicar,Por hacer,,,No,,\n' },
  { ruta: `Export/Proyectos ${A}/Tareas ${B}/Elegir dominio ${D}.md`, texto: `# Elegir dominio\n\nEstado: Hecho\nFecha: November 22, 2026\nHoras: 1\n\nComparar precios. Relacionado con [Diseñar la portada](Dise%C3%B1ar%20la%20portada%20${E}.md).\n` },
  { ruta: `Export/Proyectos ${A}/Tareas ${B}/Diseñar la portada ${E}.md`, texto: `# Diseñar la portada\n\nEstado: En curso\n\nBocetos.\n` },
  { ruta: `Export/Proyectos ${A}/Tareas ${B}/Escribir Sobre mí ${F}.md`, texto: `# Escribir "Sobre mí"\n\nEstado: Por hacer\n` },
  { ruta: `Export/Untitled ${G}.md`, texto: '# Untitled\n\nUno\n' },
  { ruta: `Export/Untitled ${H}.md`, texto: '# Untitled\n\nDos\n' },
  { ruta: `Export/Proyectos ${A}/foto.png`, texto: '' },
];

beforeEach(async () => { await db.delete(); await db.open(); });

describe('F4 export «Markdown y CSV»', () => {
  it('detecta el formato y lee CSV con comillas y BOM', () => {
    expect(esExportBloques(muestra())).toBe(true);
    expect(esExportBloques([{ ruta: 'notas/a.md' }])).toBe(false);
    expect(leerCsv('﻿a,b\n"x, y","di ""hola"""\n')).toEqual([['a', 'b'], ['x, y', 'di "hola"']]);
  });
  it('fechas y tipos', () => {
    expect(aFechaISO('November 3, 2026')).toBe('2026-11-03');
    expect(aFechaISO('November 3, 2026 9:30 AM')).toBe('2026-11-03');
    expect(aFechaISO('November 27, 2026 → November 29, 2026')).toBe('2026-11-27');
    expect(aFechaISO('3 de noviembre de 2026')).toBe('2026-11-03');
    expect(aFechaISO('2026/11/30')).toBe('2026-11-30');
    expect(inferirTipo('Horas', ['1', '4', ''])).toBe('numero');
    expect(inferirTipo('Hecho', ['Yes', 'No'])).toBe('casilla');
    expect(inferirTipo('Estado', ['Hecho', 'En curso', 'Por hacer', 'Por hacer'])).toBe('seleccion');
    expect(inferirTipo('Etiquetas', ['web, diseño', 'diseño', 'web, texto'])).toBe('multiseleccion');
    expect(inferirTipo('Notas', ['Un texto largo que no es una opción porque pasa de cuarenta letras', 'otro'])).toBe('texto');
  });
  it('convierte páginas, bases, filas y enlaces', () => {
    const { archivos, bases, registros } = convertirExportBloques(muestra());
    expect(bases).toBe(1);
    expect(registros).toBe(4); // 3 con .md + «Publicar», que solo está en el _all.csv
    const rutas = archivos.map((a) => a.ruta);
    expect(rutas).toEqual(expect.arrayContaining(['Export/Proyectos.md', 'Export/Proyectos/Web personal.md', 'Export/Proyectos/Tareas.md', 'Export/Proyectos/Tareas/Elegir dominio.md', 'Export/Proyectos/Tareas/Publicar.md', 'Export/Untitled.md', 'Export/Untitled (2).md']));
    const p = archivos.find((a) => a.ruta === 'Export/Proyectos.md')!.texto;
    expect(p).toContain('[[Tareas]]');
    expect(p).toContain('[[Web personal|la web]]');
    const web = archivos.find((a) => a.ruta === 'Export/Proyectos/Web personal.md')!.texto;
    expect(web).toContain('[[Proyectos]]');
    const fila = archivos.find((a) => a.ruta === 'Export/Proyectos/Tareas/Elegir dominio.md')!.texto;
    expect(fila).toMatch(/estado: Hecho/);
    expect(fila).not.toMatch(/^Estado: Hecho/m); // el bloque de propiedades sale del cuerpo
    expect(fila).toContain('[[Diseñar la portada]]');
  });
  it('importa como espacio con una base de verdad', async () => {
    const inf = await importarBoveda('Export', muestra(), []);
    expect(inf.bases).toBe(1);
    const ps = await db.paginas.where('espacioId').equals(inf.espacioId).toArray();
    const base = ps.find((x) => x.titulo === 'Tareas')!;
    expect(base.base?.propiedades.map((x) => [x.nombre, x.tipo])).toEqual([['Estado', 'seleccion'], ['Fecha', 'fecha'], ['Horas', 'numero'], ['Hecho', 'casilla'], ['Etiquetas', 'multiseleccion'], ['Enlace', 'url']]);
    expect(base.base?.vistas.map((v) => v.tipo)).toEqual(['tabla', 'tablero', 'calendario']);
    expect(base.padreId).toBe(ps.find((x) => x.titulo === 'Proyectos')!.id);
    const regs = ps.filter((x) => x.padreId === base.id);
    expect(regs.map((r) => r.titulo).sort()).toEqual(['Diseñar la portada', 'Elegir dominio', 'Escribir "Sobre mí"', 'Publicar']);
    const ed = regs.find((r) => r.titulo === 'Elegir dominio')!;
    expect(ed.propiedades).toMatchObject({ estado: 'Hecho', fecha: '2026-11-22', horas: 1, hecho: true, etiquetas: ['web', 'diseño'], enlace: 'https://ejemplo.com' });
    expect(regs.find((r) => r.titulo === 'Diseñar la portada')!.propiedades.fecha).toBe('2026-11-27');
    expect(ps.filter((x) => x.titulo === 'Untitled')).toHaveLength(2);
    expect(inf.omitidos.some((o) => o.endsWith('foto.png'))).toBe(true);
    // los enlaces convertidos cuentan como enlaces
    expect(await db.enlaces.where('espacioId').equals(inf.espacioId).count()).toBeGreaterThan(0);
  });
});
