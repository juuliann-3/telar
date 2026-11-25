import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { importarBoveda } from './importar';
import * as r from './repo';
import { construirGrafo } from './grafo';

beforeEach(async () => { await db.delete(); await db.open(); });

const pag = async (t: string) => (await db.paginas.toArray()).find((p) => p.titulo === t)!;

describe('importar bóveda de Obsidian', () => {
  it('carpetas, notas de carpeta, frontmatter, ocultos y adjuntos', async () => {
    const inf = await importarBoveda('Mi bóveda', [
      { ruta: 'Boveda/Inicio.md', texto: '---\ntags: [hub]\naliases: [Home]\n---\nVer [[Proyecto A]] y [[Lectura]]' },
      { ruta: 'Boveda/Proyectos/Proyecto A.md', texto: 'Hola #trabajo' },
      { ruta: 'Boveda/Proyectos/Proyecto A/Tarea 1.md', texto: 'de [[Proyecto A]]' },
      { ruta: 'Boveda/Libros/Libros.md', texto: 'nota de carpeta' },
      { ruta: 'Boveda/Libros/Lectura.md', texto: 'libro' },
      { ruta: 'Boveda/Daily/2026-11-20.md', texto: 'diario' },
      { ruta: 'Boveda/Templates/Reunión.md', texto: '{{fecha}}' },
      { ruta: 'Boveda/.obsidian/app.json', texto: '{}' },
    ], ['Boveda/adjuntos/foto.png', 'Boveda/.obsidian/workspace']);
    expect(inf).toMatchObject({ paginas: 7, carpetas: 1, plantillas: 1, diarias: 1, ocultos: 2 });
    expect(inf.omitidos).toEqual(['adjuntos/foto.png']);
    const proyectos = await pag('Proyectos');
    expect(proyectos.icono).toBe('📁');
    expect((await pag('Proyecto A')).padreId).toBe(proyectos.id);
    expect((await pag('Tarea 1')).padreId).toBe((await pag('Proyecto A')).id);
    expect((await pag('Lectura')).padreId).toBe((await pag('Libros')).id);
    expect((await pag('Libros')).padreId).toBeNull();
    expect((await pag('Inicio')).propiedades).toEqual({ tags: ['hub'], aliases: ['Home'] });
    expect((await pag('2026-11-20')).fechaDiaria).toBe('2026-11-20');
    expect((await pag('Reunión')).esPlantilla).toBe(1);
    // enlaces y backlinks funcionan
    const bl = await r.backlinks(await pag('Proyecto A'));
    expect(bl.map((b) => b.pagina.titulo).sort()).toEqual(['Inicio', 'Tarea 1']);
    const g = construirGrafo(await db.paginas.toArray(), await db.enlaces.toArray());
    expect(g.aristas.length).toBe(3);
  });

  it('el .zip exportado por la app se reimporta igual', async () => {
    const e = await r.crearEspacio('Original', true);
    const files = await r.archivosEspacio(e.id);
    const inf = await importarBoveda('Copia', files.map((f) => ({ ruta: `Original/${f.ruta.replace(`espacios/${e.id}/`, '')}`, texto: f.texto })));
    const orig = (await db.paginas.where('espacioId').equals(e.id).toArray()).filter((p) => !p.enPapeleraEn);
    const copia = await db.paginas.where('espacioId').equals(inf.espacioId).toArray();
    expect(copia.length).toBe(orig.length);
    const t = (ps: typeof orig) => ps.map((p) => `${p.titulo}|${p.esPlantilla}|${p.fechaDiaria}|${!!p.base}|${p.cuerpo.trimEnd().length}`).sort();
    expect(t(copia)).toEqual(t(orig));
    const web = copia.find((p) => p.titulo === 'Web personal')!;
    expect(copia.find((p) => p.titulo === 'Tareas de la web')!.padreId).toBe(web.id);
  });
});

describe('grafo', () => {
  it('local a 1 y 2 saltos, huérfanas y fantasmas', async () => {
    const e = await r.crearEspacio('G', false);
    const a = await r.crearPagina({ espacioId: e.id, titulo: 'A', cuerpo: '[[B]] [[Nada]]' });
    await r.crearPagina({ espacioId: e.id, titulo: 'B', cuerpo: '[[C]]' });
    await r.crearPagina({ espacioId: e.id, titulo: 'C' });
    await r.crearPagina({ espacioId: e.id, titulo: 'Sola' });
    const ps = await db.paginas.toArray(); const en = await db.enlaces.toArray();
    expect(construirGrafo(ps, en).nodos.map((n) => n.titulo).sort()).toEqual(['A', 'B', 'C']);
    expect(construirGrafo(ps, en, { huerfanas: true }).nodos.length).toBe(4);
    expect(construirGrafo(ps, en, { fantasmas: true }).nodos.some((n) => n.tipo === 'fantasma' && n.titulo === 'Nada')).toBe(true);
    expect(construirGrafo(ps, en, { centro: a.id, profundidad: 1 }).nodos.map((n) => n.titulo).sort()).toEqual(['A', 'B']);
    expect(construirGrafo(ps, en, { centro: a.id, profundidad: 2 }).nodos.map((n) => n.titulo).sort()).toEqual(['A', 'B', 'C']);
  });
});

describe('nombre del espacio importado', () => {
  it('usa el nombre guardado en el export o la carpeta raíz, no el del archivo', async () => {
    const a = await importarBoveda('3f9a-uuid', [{ ruta: 'Mis apuntes/Nota.md', texto: 'x' }]);
    expect((await db.espacios.get(a.espacioId))!.nombre).toBe('Mis apuntes');
    const b = await importarBoveda('3f9a-uuid', [{ ruta: 'X/espacio.json', texto: '{"nombre":"Trabajo"}' }, { ruta: 'X/N.md', texto: 'y' }]);
    expect((await db.espacios.get(b.espacioId))!.nombre).toBe('Trabajo');
  });
});
