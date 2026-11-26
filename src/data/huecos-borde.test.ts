// replica-test 26-11-2026 (tarde): bordes de los 5 huecos
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import * as r from './repo';
import * as b from './bases';
import { importarBoveda, leerZip } from './importar';

let esp = '';
beforeEach(async () => { await db.delete(); await db.open(); esp = (await r.crearEspacio('P', false)).id; });

describe('relación: títulos con caracteres especiales', () => {
  it('R-E2 un título con «|» o «#» no se rompe al enlazarlo', async () => {
    const destino = await b.crearBase(esp, null, 'Planes');
    const raro = await b.crearRegistro(destino.id, { [b.TITULO]: 'Plan A|B #1' });
    const t = await b.crearBase(esp, null, 'Tareas');
    const k = await b.anadirPropiedad(t.id, 'Plan', 'relacion', { baseDestino: destino.id });
    const reg = await b.crearRegistro(t.id, { [b.TITULO]: 'x', [k]: b.convertir([raro.titulo], 'relacion') });
    const v = (await db.paginas.get(reg.id))!.propiedades[k];
    expect(b.titulosRelacion(v)).toEqual(['Plan A|B #1']);
  });
});

describe('base-consulta: valores que no son opciones', () => {
  it('B-E4 agrupar no pierde páginas cuyo valor no está entre las opciones', async () => {
    await r.crearPagina({ espacioId: esp, titulo: 'Una', cuerpo: '#web', propiedades: { estado: 'Bloqueado' } });
    await r.crearPagina({ espacioId: esp, titulo: 'Dos', cuerpo: '#web', propiedades: { estado: 'Hecho' } });
    const base = await b.crearBase(esp, null, 'Web');
    await b.ponerOrigen(base.id, { tipo: 'consulta', etiqueta: 'web' });
    const def = (await db.paginas.get(base.id))!.base!;
    const grupos = b.agrupar(def, 'estado', await b.registros(base.id));
    const todas = grupos.flatMap((g) => g.registros.map((x) => x.titulo)).sort();
    expect(todas).toEqual(['Dos', 'Una']);
    expect(grupos.map((g) => g.valor)).toContain('Bloqueado');
  });
});

describe('exportar e importar conserva los huecos', () => {
  it('portada, relación y base-consulta sobreviven al .zip', async () => {
    const proy = await b.crearBase(esp, null, 'Proyectos');
    await b.crearRegistro(proy.id, { [b.TITULO]: 'Web' });
    const t = await b.crearBase(esp, null, 'Tareas');
    const k = await b.anadirPropiedad(t.id, 'Proyecto', 'relacion', { baseDestino: proy.id });
    await b.crearRegistro(t.id, { [b.TITULO]: 'Diseñar', [k]: ['[[Web]]'] });
    const c = await b.crearBase(esp, null, 'Consulta');
    await b.ponerOrigen(c.id, { tipo: 'consulta', etiqueta: 'web' });
    await r.actualizarPagina(proy.id, { portada: 'https://img.ejemplo/a.jpg' });
    const zip = await r.exportarZip(esp);
    const datos = new Uint8Array(await zip.arrayBuffer());
    const { archivos, otros } = await leerZip(datos);
    const inf = await importarBoveda('Copia', archivos, otros);
    const ps = await db.paginas.where('espacioId').equals(inf.espacioId).toArray();
    const nuevaProy = ps.find((p) => p.titulo === 'Proyectos')!;
    expect(nuevaProy.portada).toBe('https://img.ejemplo/a.jpg');
    expect(ps.find((p) => p.titulo === 'Consulta')!.base?.origen).toMatchObject({ tipo: 'consulta', etiqueta: 'web' });
    const dt = ps.find((p) => p.titulo === 'Tareas')!.base!.propiedades.find((p) => p.clave === k)!;
    expect(dt.tipo).toBe('relacion');
    // la copia apunta a la base de la copia, no a la del espacio original
    expect(dt.baseDestino).toBe(nuevaProy.id);
  });
});

describe('importar una copia conserva la plantilla diaria', () => {
  it('la plantilla de la nota del día apunta a la plantilla de la copia', async () => {
    const pl = await r.crearPagina({ espacioId: esp, titulo: 'Diaria', esPlantilla: true, cuerpo: '## Hoy' });
    await db.espacios.update(esp, { ajustes: { semanaEmpieza: 1, plantillaDiariaId: pl.id } });
    const zip = await r.exportarZip(esp);
    const { archivos, otros } = await leerZip(new Uint8Array(await zip.arrayBuffer()));
    const inf = await importarBoveda('Copia', archivos, otros);
    const e = await db.espacios.get(inf.espacioId);
    const nueva = (await db.paginas.where('espacioId').equals(inf.espacioId).toArray()).find((p) => p.titulo === 'Diaria')!;
    expect(e!.ajustes.plantillaDiariaId).toBe(nueva.id);
  });
});
