import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import * as r from './repo';
import * as b from './bases';

let esp = '';
beforeEach(async () => { await db.delete(); await db.open(); esp = (await r.crearEspacio('P', false)).id; });

describe('bases de datos', () => {
  it('crea base con esquema por defecto y registros como subpáginas', async () => {
    const base = await b.crearBase(esp, null, 'Tareas');
    expect(base.base?.propiedades.map((p) => p.clave)).toEqual(['estado', 'fecha']);
    const reg = await b.crearRegistro(base.id, { [b.TITULO]: 'Comprar pan', estado: 'Por hacer', fecha: '2026-12-01' });
    expect(reg.padreId).toBe(base.id);
    expect(reg.propiedades).toEqual({ estado: 'Por hacer', fecha: '2026-12-01' });
    expect((await b.registros(base.id)).length).toBe(1);
  });

  it('el archivo lleva el esquema en el frontmatter y la ruta anida los registros', async () => {
    const base = await b.crearBase(esp, null, 'Tareas');
    await b.crearRegistro(base.id, { [b.TITULO]: 'Uno', estado: 'Hecho' });
    const files = await r.archivosEspacio(esp);
    const def = files.find((f) => f.ruta.endsWith('/Tareas.md'))!.texto;
    expect(def).toMatch(/base:\n\s+propiedades:/);
    const uno = files.find((f) => f.ruta.endsWith('/Tareas/Uno.md'))!.texto;
    expect(uno).toContain('estado: Hecho');
  });

  it('añadir, renombrar, cambiar tipo y borrar propiedad', async () => {
    const base = await b.crearBase(esp, null, 'T');
    const k = await b.anadirPropiedad(base.id, 'Horas estimadas', 'texto');
    expect(k).toBe('horas_estimadas');
    const a = await b.crearRegistro(base.id, { horas_estimadas: '3,5' });
    const c = await b.crearRegistro(base.id, { horas_estimadas: 'mucho' });
    await b.cambiarTipo(base.id, k, 'numero');
    expect((await db.paginas.get(a.id))!.propiedades.horas_estimadas).toBe(3.5);
    expect((await db.paginas.get(c.id))!.propiedades.horas_estimadas).toBeUndefined();
    await b.renombrarPropiedad(base.id, k, 'Horas');
    expect((await db.paginas.get(base.id))!.base!.propiedades.find((p) => p.clave === k)!.nombre).toBe('Horas');
    await b.borrarPropiedad(base.id, k);
    expect('horas_estimadas' in (await db.paginas.get(a.id))!.propiedades).toBe(false);
  });

  it('texto a selección crea opciones con los valores existentes', async () => {
    const base = await b.crearBase(esp, null, 'T');
    const k = await b.anadirPropiedad(base.id, 'Área', 'texto');
    await b.crearRegistro(base.id, { [k]: 'Casa' });
    await b.crearRegistro(base.id, { [k]: 'Uni' });
    await b.cambiarTipo(base.id, k, 'seleccion');
    expect((await db.paginas.get(base.id))!.base!.propiedades.find((p) => p.clave === k)!.opciones!.map((o) => o.valor)).toEqual(['Casa', 'Uni']);
  });

  it('filtra, ordena y agrupa', async () => {
    const base = await b.crearBase(esp, null, 'T');
    const n = await b.anadirPropiedad(base.id, 'Horas', 'numero');
    await b.crearRegistro(base.id, { [b.TITULO]: 'Álgebra', estado: 'En curso', [n]: 5, fecha: '2026-12-10' });
    await b.crearRegistro(base.id, { [b.TITULO]: 'Bici', estado: 'Hecho', [n]: 1 });
    await b.crearRegistro(base.id, { [b.TITULO]: 'cálculo', estado: 'Por hacer', [n]: 3, fecha: '2026-11-30' });
    const def = (await db.paginas.get(base.id))!.base!;
    const regs = await b.registros(base.id);
    const v = (o: Partial<b.Vista>): b.Vista => ({ id: 'x', nombre: 'x', tipo: 'tabla', filtros: [], orden: [], ...o });
    const t = (ps: { titulo: string }[]) => ps.map((p) => p.titulo);
    expect(t(b.consultar(def, v({ orden: [{ clave: b.TITULO, dir: 'asc' }] }), regs))).toEqual(['Álgebra', 'Bici', 'cálculo']);
    expect(t(b.consultar(def, v({ orden: [{ clave: n, dir: 'desc' }] }), regs))).toEqual(['Álgebra', 'cálculo', 'Bici']);
    expect(t(b.consultar(def, v({ orden: [{ clave: 'estado', dir: 'asc' }] }), regs))).toEqual(['cálculo', 'Álgebra', 'Bici']);
    expect(t(b.consultar(def, v({ filtros: [{ clave: 'estado', op: 'no_es', valor: 'Hecho' }] }), regs)).length).toBe(2);
    expect(t(b.consultar(def, v({ filtros: [{ clave: n, op: 'mayor', valor: 2 }, { clave: 'fecha', op: 'antes', valor: '2026-12-01' }] }), regs))).toEqual(['cálculo']);
    expect(t(b.consultar(def, v({ filtros: [{ clave: b.TITULO, op: 'contiene', valor: 'calculo' }] }), regs))).toEqual(['cálculo']);
    expect(t(b.consultar(def, v({ filtros: [{ clave: 'fecha', op: 'vacio' }] }), regs))).toEqual(['Bici']);
    const g = b.agrupar(def, 'estado', regs);
    expect(g.map((x) => [x.valor, x.registros.length])).toEqual([[null, 0], ['Por hacer', 1], ['En curso', 1], ['Hecho', 1]]);
  });

  it('borrar opción la quita de los registros; vistas nuevas eligen propiedad', async () => {
    const base = await b.crearBase(esp, null, 'T');
    const a = await b.crearRegistro(base.id, { estado: 'Hecho' });
    await b.borrarOpcion(base.id, 'estado', 'Hecho');
    expect((await db.paginas.get(a.id))!.propiedades.estado).toBeUndefined();
    const id = await b.anadirVista(base.id, 'calendario');
    expect((await db.paginas.get(base.id))!.base!.vistas.find((v) => v.id === id)!.propiedadFecha).toBe('fecha');
  });

  it('plantilla por defecto de la base', async () => {
    const base = await b.crearBase(esp, null, 'T');
    const t = await r.crearPagina({ espacioId: esp, titulo: 'Tarea', esPlantilla: true, cuerpo: '## Notas de {{titulo}}' });
    await b.guardarDef(base.id, (d) => ({ ...d, plantilla: t.id }));
    const reg = await b.crearRegistro(base.id, {}, 'X');
    expect(reg.cuerpo).toBe('## Notas de X');
  });
});

describe('resúmenes', () => {
  it('suma, media, mín, máx, marcadas, fechas y distintos', async () => {
    const base = await b.crearBase(esp, null, 'R');
    const h = await b.anadirPropiedad(base.id, 'Horas', 'numero');
    const c = await b.anadirPropiedad(base.id, 'Hecho', 'casilla');
    await b.crearRegistro(base.id, { [h]: 2, [c]: true, fecha: '2026-12-05', estado: 'Hecho' });
    await b.crearRegistro(base.id, { [h]: 3.5, fecha: '2026-11-30', estado: 'Hecho' });
    await b.crearRegistro(base.id, { estado: 'En curso' });
    const def = (await db.paginas.get(base.id))!.base!;
    const regs = await b.registros(base.id);
    const d = (k: string) => def.propiedades.find((p) => p.clave === k);
    expect(b.resumir(d(h), h, 'suma', regs)).toBe('5,5');
    expect(b.resumir(d(h), h, 'media', regs)).toBe('2,75');
    expect(b.resumir(d(h), h, 'vacios', regs)).toBe('1');
    expect(b.resumir(d(c), c, 'porcentaje', regs)).toBe('33,33 %');
    expect(b.resumir(d('fecha'), 'fecha', 'min', regs)).toBe('30 nov 2026');
    expect(b.resumir(d('estado'), 'estado', 'unicos', regs)).toBe('2');
    expect(b.resumir(undefined, b.TITULO, 'recuento', regs)).toBe('3');
  });
});

describe('F7 colores propios', () => {
  it('cambia el color de una opción y colorea filas según la propiedad de la vista', async () => {
    const base = await b.crearBase(esp, null, 'Tareas');
    await b.colorearOpcion(base.id, 'estado', 'Hecho', 'pink');
    const reg = await b.crearRegistro(base.id, { [b.TITULO]: 'Uno', estado: 'Hecho' });
    const sin = await b.crearRegistro(base.id, { [b.TITULO]: 'Dos' });
    const def = (await db.paginas.get(base.id))!.base!;
    expect(b.colorOpcion(def.propiedades[0], 'Hecho')).toBe('pink');
    const vista = { ...def.vistas[0], colorFilas: 'estado' };
    expect(b.colorFila(def, vista, reg)).toBe('pink');
    expect(b.colorFila(def, vista, sin)).toBeUndefined();
    expect(b.colorFila(def, def.vistas[0], reg)).toBeUndefined();
    // el color viaja en el frontmatter del repo
    const files = await r.archivosEspacio(esp);
    expect(files.find((f) => f.ruta.endsWith('/Tareas.md'))!.texto).toMatch(/color: pink/);
  });
});

describe('relación entre bases', () => {
  it('guarda [[Título]], cuenta como enlace, se renombra y se filtra', async () => {
    const proyectos = await b.crearBase(esp, null, 'Proyectos');
    const web = await b.crearRegistro(proyectos.id, { [b.TITULO]: 'Web personal' });
    const tareas = await b.crearBase(esp, null, 'Tareas');
    const k = await b.anadirPropiedad(tareas.id, '', 'relacion', { baseDestino: proyectos.id });
    const def = (await db.paginas.get(tareas.id))!.base!.propiedades.find((p) => p.clave === k)!;
    expect(def).toMatchObject({ nombre: 'Relación', tipo: 'relacion', baseDestino: proyectos.id });
    const t1 = await b.crearRegistro(tareas.id, { [b.TITULO]: 'Diseñar', [k]: b.convertir(['Web personal'], 'relacion') });
    expect((await db.paginas.get(t1.id))!.propiedades[k]).toEqual(['[[Web personal]]']);
    // archivo: lista YAML con el enlace
    const f = (await r.archivosEspacio(esp)).find((x) => x.ruta.endsWith('/Diseñar.md'))!.texto;
    expect(f).toContain('[[Web personal]]');
    // backlinks: la tarea aparece en el proyecto
    expect((await r.backlinks((await db.paginas.get(web.id))!)).map((x) => x.pagina.titulo)).toContain('Diseñar');
    // renombrar el proyecto actualiza la relación
    await r.renombrarPagina(web.id, 'Mi web');
    expect((await db.paginas.get(t1.id))!.propiedades[k]).toEqual(['[[Mi web]]']);
    // filtro «contiene»
    const vista = { ...(await db.paginas.get(tareas.id))!.base!.vistas[0], filtros: [{ clave: k, op: 'contiene' as const, valor: 'mi w' }] };
    const regs = await b.registros(tareas.id);
    expect(b.consultar((await db.paginas.get(tareas.id))!.base!, vista, regs).map((x) => x.titulo)).toEqual(['Diseñar']);
    expect(b.titulosRelacion(['[[A|alias]]', 'B'])).toEqual(['A', 'B']);
  });
});

describe('bases sobre todas las páginas (consulta)', () => {
  it('filtra por etiqueta (anidada), carpeta y propiedad; crea páginas que cumplen; no toca datos ajenos', async () => {
    const proy = await r.crearPagina({ espacioId: esp, titulo: 'Proyectos' });
    const a = await r.crearPagina({ espacioId: esp, padreId: proy.id, titulo: 'Web', cuerpo: '#proyecto/web', propiedades: { estado: 'En curso', horas: 4 } });
    await r.crearPagina({ espacioId: esp, titulo: 'Suelta', cuerpo: '#proyecto', propiedades: { estado: 'Hecho' } });
    await r.crearPagina({ espacioId: esp, padreId: proy.id, titulo: 'Sin etiqueta' });
    await r.crearPagina({ espacioId: esp, titulo: 'Plantilla', cuerpo: '#proyecto', esPlantilla: true });
    const base = await b.crearBase(esp, null, 'Todo lo de proyectos');
    await b.ponerOrigen(base.id, { tipo: 'consulta', etiqueta: '#proyecto' });
    expect((await b.registros(base.id)).map((p) => p.titulo).sort()).toEqual(['Suelta', 'Web']);
    await b.ponerOrigen(base.id, { tipo: 'consulta', etiqueta: 'proyecto', dentroDe: proy.id });
    expect((await b.registros(base.id)).map((p) => p.titulo)).toEqual(['Web']);
    await b.ponerOrigen(base.id, { tipo: 'consulta', conPropiedad: 'estado' });
    const regs = await b.registros(base.id);
    expect(regs.map((p) => p.titulo).sort()).toEqual(['Suelta', 'Web']);
    // sugerencias de columnas con tipo
    const def = (await db.paginas.get(base.id))!.base!;
    const sug = b.propiedadesSugeridas({ ...def, propiedades: [] }, regs);
    // dos valores distintos en dos páginas no bastan para deducir una selección: queda como texto
    expect(sug).toEqual([{ clave: 'estado', tipo: 'texto' }, { clave: 'horas', tipo: 'numero' }]);
    // crear desde la consulta: nace cumpliéndola
    await b.ponerOrigen(base.id, { tipo: 'consulta', etiqueta: 'proyecto', dentroDe: proy.id });
    const nueva = await b.crearRegistro(base.id, { [b.TITULO]: 'Nueva' });
    expect(nueva.padreId).toBe(proy.id);
    expect(nueva.propiedades.tags).toEqual(['proyecto']);
    expect((await b.registros(base.id)).map((p) => p.titulo).sort()).toEqual(['Nueva', 'Web']);
    // borrar la columna no borra el dato de la nota
    await b.borrarPropiedad(base.id, 'estado');
    expect((await db.paginas.get(a.id))!.propiedades.estado).toBe('En curso');
    // el origen viaja en el frontmatter de la base
    const f = (await r.archivosEspacio(esp)).find((x) => x.ruta.endsWith('/Todo lo de proyectos.md'))!.texto;
    expect(f).toMatch(/origen:\n\s+tipo: consulta/);
  });
});
