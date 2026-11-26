// Bases de datos. Una base es una página con `base:` en el frontmatter (esquema y vistas);
// sus registros son sus subpáginas, con los valores en el frontmatter de cada una.
// En el repo: `Tareas.md` (definición) + `Tareas/<registro>.md`.
import { ulid } from 'ulid';
import { db, type ID, type Pagina } from './db';
import { crearPagina, indexar } from './repo';
import { normalizar } from './text';
import type { PillColor } from '../ui/base';

export type TipoProp = 'texto' | 'numero' | 'seleccion' | 'multiseleccion' | 'fecha' | 'casilla' | 'url' | 'relacion';
export interface Opcion { valor: string; color: PillColor }
export interface DefProp { clave: string; nombre: string; tipo: TipoProp; opciones?: Opcion[]; baseDestino?: ID /* relación: id de la base enlazada */ }
export type TipoVista = 'tabla' | 'tablero' | 'calendario' | 'lista' | 'galeria';
export type Op = 'contiene' | 'no_contiene' | 'es' | 'no_es' | 'vacio' | 'no_vacio' | 'mayor' | 'menor' | 'antes' | 'despues';
export interface Filtro { clave: string; op: Op; valor?: string | number | boolean }
export interface Orden { clave: string; dir: 'asc' | 'desc' }
export interface Vista {
  id: string; nombre: string; tipo: TipoVista;
  filtros: Filtro[]; orden: Orden[];
  agruparPor?: string; propiedadFecha?: string; visibles?: string[];
  resumenes?: Record<string, TipoResumen>;
  plegados?: string[]; // grupos plegados en la tabla
  colorFilas?: string; // F7: propiedad de selección que da color a filas y tarjetas
}
/** De dónde salen los registros: sus subpáginas (por defecto) o las páginas del espacio que cumplan todas las condiciones dadas. */
export interface Origen { tipo: 'consulta'; etiqueta?: string; dentroDe?: ID; conPropiedad?: string }
export interface DefBase { propiedades: DefProp[]; vistas: Vista[]; plantilla?: ID; origen?: Origen }
export const esConsulta = (d?: DefBase | null): d is DefBase & { origen: Origen } => d?.origen?.tipo === 'consulta';

export const TITULO = '__titulo'; // clave virtual de la columna de título

export const NOMBRE_TIPO: Record<TipoProp, string> = {
  texto: 'Texto', numero: 'Número', seleccion: 'Selección', multiseleccion: 'Selección múltiple', fecha: 'Fecha', casilla: 'Casilla', url: 'Enlace', relacion: 'Relación',
};
export const NOMBRE_VISTA: Record<TipoVista, string> = { tabla: 'Tabla', tablero: 'Tablero', calendario: 'Calendario', lista: 'Lista', galeria: 'Galería' };
const COLORES: PillColor[] = ['gray', 'blue', 'green', 'yellow', 'orange', 'red', 'purple', 'pink', 'brown'];

export function defPorDefecto(): DefBase {
  return {
    propiedades: [
      { clave: 'estado', nombre: 'Estado', tipo: 'seleccion', opciones: [{ valor: 'Por hacer', color: 'gray' }, { valor: 'En curso', color: 'blue' }, { valor: 'Hecho', color: 'green' }] },
      { clave: 'fecha', nombre: 'Fecha', tipo: 'fecha' },
    ],
    vistas: [{ id: 'v' + ulid().slice(-6), nombre: 'Tabla', tipo: 'tabla', filtros: [], orden: [] }],
  };
}

export const esBase = (p?: Pagina | null): boolean => !!p?.base;

/* ---------------- lectura y escritura ---------------- */
export async function crearBase(espacioId: ID, padreId: ID | null, titulo = 'Base de datos sin título'): Promise<Pagina> {
  const p = await crearPagina({ espacioId, padreId, titulo, icono: '🗃️' });
  const n = { ...p, base: defPorDefecto() };
  await db.paginas.put(n);
  return n;
}

export async function guardarDef(baseId: ID, cambiar: (d: DefBase) => DefBase) {
  await db.transaction('rw', db.paginas, async () => {
    const p = await db.paginas.get(baseId);
    if (!p?.base) return;
    await db.paginas.put({ ...p, base: cambiar(structuredClone(p.base)), actualizadoEn: Date.now() });
  });
}

export async function registros(baseId: ID): Promise<Pagina[]> {
  const b = await db.paginas.get(baseId);
  if (!b) return [];
  if (!esConsulta(b.base)) return (await db.paginas.where('[espacioId+padreId]').equals([b.espacioId, baseId]).toArray()).filter((p) => !p.enPapeleraEn);
  return paginasDeConsulta(b.espacioId, b.base.origen, baseId);
}

/** Páginas del espacio que cumplen el origen de una base-consulta (sin plantillas, papelera ni otras bases). */
export async function paginasDeConsulta(espacioId: ID, o: Origen, excluir?: ID): Promise<Pagina[]> {
  let ps = (await db.paginas.where('espacioId').equals(espacioId).toArray()).filter((p) => !p.enPapeleraEn && !p.esPlantilla && !p.base && p.id !== excluir);
  const etiqueta = o.etiqueta?.trim().replace(/^#/, '');
  if (etiqueta) {
    // #proyecto incluye #proyecto/web, como las etiquetas anidadas
    const t = normalizar(etiqueta);
    const con = new Set((await db.etiquetas.where('espacioId').equals(espacioId).toArray()).filter((e) => { const n = normalizar(e.etiqueta); return n === t || n.startsWith(t + '/'); }).map((e) => e.paginaId));
    ps = ps.filter((p) => con.has(p.id));
  }
  if (o.dentroDe) {
    const hijos = new Map<ID, ID[]>();
    for (const p of await db.paginas.where('espacioId').equals(espacioId).toArray()) if (p.padreId) hijos.set(p.padreId, [...(hijos.get(p.padreId) ?? []), p.id]);
    const dentro = new Set<ID>(); const cola = [o.dentroDe];
    while (cola.length) for (const h of hijos.get(cola.shift()!) ?? []) if (!dentro.has(h)) { dentro.add(h); cola.push(h); }
    ps = ps.filter((p) => dentro.has(p.id));
  }
  const prop = o.conPropiedad?.trim();
  if (prop) ps = ps.filter((p) => Object.prototype.hasOwnProperty.call(p.propiedades, prop));
  return ps;
}

/** Claves de propiedades que tienen esas páginas y la base aún no muestra, con un tipo deducido de sus valores. */
export function propiedadesSugeridas(def: DefBase, regs: Pagina[]): { clave: string; tipo: TipoProp }[] {
  const ya = new Set(def.propiedades.map((p) => p.clave));
  const vals = new Map<string, unknown[]>();
  for (const r of regs) for (const [k, v] of Object.entries(r.propiedades)) if (!ya.has(k) && k !== 'tags') vals.set(k, [...(vals.get(k) ?? []), v]);
  return [...vals.entries()].map(([clave, vs]) => {
    const planos = vs.flatMap((v) => (Array.isArray(v) ? [v.join(', ')] : [v]));
    let tipo: TipoProp = 'texto';
    if (vs.some((v) => Array.isArray(v) && v.some((x) => typeof x === 'string' && x.startsWith('[[')))) tipo = 'relacion';
    else if (vs.some(Array.isArray)) tipo = 'multiseleccion';
    else if (planos.every((v) => typeof v === 'boolean')) tipo = 'casilla';
    else if (planos.every((v) => typeof v === 'number')) tipo = 'numero';
    else if (planos.every((v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v))) tipo = 'fecha';
    else if (planos.every((v) => typeof v === 'string' && /^https?:\/\//.test(v))) tipo = 'url';
    else { const d = new Set(planos.map(String)); if (d.size <= 8 && planos.length >= d.size * 2) tipo = 'seleccion'; }
    return { clave, tipo };
  }).sort((a, b) => a.clave.localeCompare(b.clave, 'es'));
}

/** Añade como columnas las propiedades sugeridas (con opciones si son de selección). */
export async function anadirSugeridas(baseId: ID, sugeridas: { clave: string; tipo: TipoProp }[], regs: Pagina[]) {
  await guardarDef(baseId, (d) => ({
    ...d,
    propiedades: [...d.propiedades, ...sugeridas.filter((s) => !d.propiedades.some((p) => p.clave === s.clave)).map((s): DefProp => {
      const p: DefProp = { clave: s.clave, nombre: s.clave.charAt(0).toUpperCase() + s.clave.slice(1).replace(/_/g, ' '), tipo: s.tipo };
      if (s.tipo === 'seleccion' || s.tipo === 'multiseleccion') {
        const vals = [...new Set(regs.flatMap((r) => { const v = r.propiedades[s.clave]; return Array.isArray(v) ? v.map(String) : v !== undefined && v !== '' ? [String(v)] : []; }))];
        p.opciones = vals.map((valor, i) => ({ valor, color: COLORES[i % COLORES.length] }));
      }
      return p;
    })],
  }));
}

export async function ponerOrigen(baseId: ID, origen?: Origen) {
  await guardarDef(baseId, (d) => ({ ...d, origen }));
}

export async function crearRegistro(baseId: ID, valores: Record<string, unknown> = {}, titulo = ''): Promise<Pagina> {
  const b = await db.paginas.get(baseId);
  if (!b?.base) throw new Error('No es una base de datos');
  const props: Record<string, unknown> = Object.fromEntries(Object.entries(valores).filter(([k]) => k !== TITULO));
  const plantilla = b.base.plantilla && (await db.paginas.get(b.base.plantilla)) ? b.base.plantilla : undefined;
  if (esConsulta(b.base)) {
    // la página nueva nace cumpliendo la consulta, para que no desaparezca nada más crearla
    const o = b.base.origen;
    const et = o.etiqueta?.trim().replace(/^#/, '');
    if (et) props.tags = [...new Set([...(Array.isArray(props.tags) ? props.tags.map(String) : []), et])];
    if (o.conPropiedad?.trim() && !(o.conPropiedad.trim() in props)) props[o.conPropiedad.trim()] = '';
    return crearPagina({ espacioId: b.espacioId, padreId: o.dentroDe ?? null, titulo: String(valores[TITULO] ?? titulo), propiedades: props, plantillaId: plantilla });
  }
  return crearPagina({ espacioId: b.espacioId, padreId: baseId, titulo: String(valores[TITULO] ?? titulo), propiedades: props, plantillaId: plantilla });
}

export async function setValor(paginaId: ID, clave: string, valor: unknown) {
  const p = await db.paginas.get(paginaId);
  if (!p) return;
  const propiedades = { ...p.propiedades };
  if (valor === null || valor === undefined || valor === '' || (Array.isArray(valor) && !valor.length)) delete propiedades[clave];
  else propiedades[clave] = valor;
  const n = { ...p, propiedades, actualizadoEn: Date.now() };
  await db.paginas.put(n);
  await indexar(n);
}

/* ---------------- esquema ---------------- */
export function claveNueva(nombre: string, existentes: string[]): string {
  const base = normalizar(nombre).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'prop';
  let k = base;
  for (let i = 2; existentes.includes(k) || k === 'tags' || k === 'base' || k === 'id' || k === 'titulo'; i++) k = `${base}_${i}`;
  return k;
}

export async function anadirPropiedad(baseId: ID, nombre: string, tipo: TipoProp, extra: { baseDestino?: ID } = {}): Promise<string> {
  let clave = '';
  await guardarDef(baseId, (d) => {
    clave = claveNueva(nombre, d.propiedades.map((p) => p.clave));
    d.propiedades.push({ clave, nombre: nombre.trim() || NOMBRE_TIPO[tipo], tipo, ...(tipo === 'seleccion' || tipo === 'multiseleccion' ? { opciones: [] } : {}), ...(tipo === 'relacion' && extra.baseDestino ? { baseDestino: extra.baseDestino } : {}) });
    return d;
  });
  return clave;
}

export const renombrarPropiedad = (baseId: ID, clave: string, nombre: string) =>
  guardarDef(baseId, (d) => ({ ...d, propiedades: d.propiedades.map((p) => (p.clave === clave ? { ...p, nombre: nombre.trim() || p.nombre } : p)) }));

/** Convierte un valor al nuevo tipo sin perder lo que tenga sentido conservar. */
export function convertir(v: unknown, a: TipoProp): unknown {
  if (v === undefined || v === null || v === '') return undefined;
  const txt = Array.isArray(v) ? v.join(', ') : String(v);
  switch (a) {
    case 'texto': case 'url': return txt;
    case 'numero': { const n = parseFloat(txt.replace(',', '.')); return Number.isFinite(n) ? n : undefined; }
    case 'seleccion': return Array.isArray(v) ? (v[0] !== undefined ? String(v[0]) : undefined) : txt;
    case 'multiseleccion': return Array.isArray(v) ? v.map(String) : txt.split(',').map((s) => s.trim()).filter(Boolean);
    case 'fecha': { const m = /^\d{4}-\d{2}-\d{2}/.exec(txt); return m ? m[0] : undefined; }
    case 'casilla': return v === true || /^(true|sí|si|x|1|hecho)$/i.test(txt);
    case 'relacion': { const ts = (Array.isArray(v) ? v.map(String) : txt.split(',')).map(tituloDeRelacion).filter(Boolean); return ts.length ? ts.map(valorRelacion) : undefined; }
  }
}

export async function cambiarTipo(baseId: ID, clave: string, tipo: TipoProp) {
  const regs = await registros(baseId);
  const b = await db.paginas.get(baseId);
  const def = b?.base?.propiedades.find((p) => p.clave === clave);
  if (!def) return;
  // las opciones de selección nacen de los valores existentes
  let opciones = def.opciones ?? [];
  if (tipo === 'seleccion' || tipo === 'multiseleccion') {
    const vals = new Set<string>();
    for (const r of regs) { const c = convertir(r.propiedades[clave], tipo); (Array.isArray(c) ? c : c ? [c] : []).forEach((x) => vals.add(String(x))); }
    for (const v of vals) if (!opciones.some((o) => o.valor === v)) opciones = [...opciones, { valor: v, color: COLORES[opciones.length % COLORES.length] }];
  }
  await guardarDef(baseId, (d) => ({ ...d, propiedades: d.propiedades.map((p) => (p.clave === clave ? { ...p, tipo, opciones: tipo === 'seleccion' || tipo === 'multiseleccion' ? opciones : undefined } : p)) }));
  // en una base-consulta las páginas no son «suyas»: cambiar el tipo solo cambia cómo se muestran, no sus datos
  if (!esConsulta(b?.base)) for (const r of regs) await setValor(r.id, clave, convertir(r.propiedades[clave], tipo));
}

export async function borrarPropiedad(baseId: ID, clave: string) {
  await guardarDef(baseId, (d) => ({
    ...d,
    propiedades: d.propiedades.filter((p) => p.clave !== clave),
    vistas: d.vistas.map((v) => ({
      ...v, filtros: v.filtros.filter((f) => f.clave !== clave), orden: v.orden.filter((o) => o.clave !== clave),
      agruparPor: v.agruparPor === clave ? undefined : v.agruparPor, propiedadFecha: v.propiedadFecha === clave ? undefined : v.propiedadFecha,
      visibles: v.visibles?.filter((k) => k !== clave),
    })),
  }));
  const b = await db.paginas.get(baseId);
  if (!esConsulta(b?.base)) for (const r of await registros(baseId)) if (clave in r.propiedades) await setValor(r.id, clave, undefined);
}

/** Añade una opción a una selección si no existe (al escribir un valor nuevo). */
export async function asegurarOpcion(baseId: ID, clave: string, valor: string): Promise<void> {
  await guardarDef(baseId, (d) => ({
    ...d,
    propiedades: d.propiedades.map((p) => (p.clave === clave && !(p.opciones ?? []).some((o) => o.valor === valor)
      ? { ...p, opciones: [...(p.opciones ?? []), { valor, color: COLORES[(p.opciones?.length ?? 0) % COLORES.length] }] } : p)),
  }));
}

export async function borrarOpcion(baseId: ID, clave: string, valor: string) {
  await guardarDef(baseId, (d) => ({ ...d, propiedades: d.propiedades.map((p) => (p.clave === clave ? { ...p, opciones: (p.opciones ?? []).filter((o) => o.valor !== valor) } : p)) }));
  for (const r of await registros(baseId)) {
    const v = r.propiedades[clave];
    if (v === valor) await setValor(r.id, clave, undefined);
    else if (Array.isArray(v) && v.includes(valor)) await setValor(r.id, clave, v.filter((x) => x !== valor));
  }
}

/** F7: cambia el color de una opción. */
export async function colorearOpcion(baseId: ID, clave: string, valor: string, color: PillColor) {
  await guardarDef(baseId, (d) => ({ ...d, propiedades: d.propiedades.map((p) => (p.clave === clave ? { ...p, opciones: (p.opciones ?? []).map((o) => (o.valor === valor ? { ...o, color } : o)) } : p)) }));
}

/** F7: color de un registro según la propiedad elegida en la vista (primer valor si es multiselección). */
export function colorFila(def: DefBase, vista: Vista, r: Pagina): PillColor | undefined {
  const prop = vista.colorFilas ? def.propiedades.find((p) => p.clave === vista.colorFilas) : undefined;
  if (!prop) return undefined;
  const v = r.propiedades[prop.clave];
  const valor = Array.isArray(v) ? v[0] : v;
  if (valor === undefined || valor === null || valor === '') return undefined;
  return prop.opciones?.find((o) => o.valor === String(valor))?.color;
}

/** «[[Título]]», «[[Título|alias]]» o «Título» → «Título». */
export const tituloDeRelacion = (v: string): string => {
  const s = v.trim();
  if (!s.startsWith('[[')) return s; // título que no cabe en un [[enlace]]: va tal cual
  return s.replace(/^\[\[/, '').replace(/\]\]$/, '').split('|')[0].split('#')[0].trim();
};
/** Cómo se guarda un título en una relación: «[[Título]]», salvo si lleva | # [ ] (no caben en un enlace) y entonces tal cual. */
export const valorRelacion = (t: string): string => (/[|#[\]]/.test(t) ? t : `[[${t}]]`);
/** Títulos enlazados en un valor de relación. */
export const titulosRelacion = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : typeof v === 'string' && v ? [v] : []).map(tituloDeRelacion).filter(Boolean);

export const colorOpcion = (def: DefProp | undefined, valor: string): PillColor => def?.opciones?.find((o) => o.valor === valor)?.color ?? 'gray';

/* ---------------- vistas ---------------- */
export async function anadirVista(baseId: ID, tipo: TipoVista): Promise<string> {
  const id = 'v' + ulid().slice(-6);
  await guardarDef(baseId, (d) => {
    const v: Vista = { id, nombre: NOMBRE_VISTA[tipo], tipo, filtros: [], orden: [] };
    if (tipo === 'tablero') v.agruparPor = d.propiedades.find((p) => p.tipo === 'seleccion')?.clave;
    if (tipo === 'calendario') v.propiedadFecha = d.propiedades.find((p) => p.tipo === 'fecha')?.clave;
    d.vistas.push(v);
    return d;
  });
  return id;
}
export const editarVista = (baseId: ID, id: string, cambios: Partial<Vista>) =>
  guardarDef(baseId, (d) => ({ ...d, vistas: d.vistas.map((v) => (v.id === id ? { ...v, ...cambios } : v)) }));
export const borrarVista = (baseId: ID, id: string) =>
  guardarDef(baseId, (d) => (d.vistas.length > 1 ? { ...d, vistas: d.vistas.filter((v) => v.id !== id) } : d));

/* ---------------- consulta (pura, testeable) ---------------- */
export const valor = (p: Pagina, clave: string): unknown => (clave === TITULO ? p.titulo : p.propiedades[clave]);
const vacio = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

export function cumple(p: Pagina, f: Filtro, def?: DefProp): boolean {
  const v = valor(p, f.clave);
  if (f.op === 'vacio') return vacio(v);
  if (f.op === 'no_vacio') return !vacio(v);
  const q = f.valor;
  const tipo = f.clave === TITULO ? 'texto' : def?.tipo ?? 'texto';
  switch (tipo) {
    case 'numero': {
      const n = typeof v === 'number' ? v : NaN; const m = Number(q);
      if (f.op === 'es') return n === m; if (f.op === 'no_es') return n !== m;
      if (f.op === 'mayor') return n > m; if (f.op === 'menor') return n < m;
      return true;
    }
    case 'casilla': return f.op === 'es' ? !!v === !!q : !!v !== !!q;
    case 'fecha': {
      const s = typeof v === 'string' ? v : '';
      if (f.op === 'es') return s === q; if (f.op === 'antes') return !!s && s < String(q); if (f.op === 'despues') return !!s && s > String(q);
      return true;
    }
    case 'relacion': {
      const ts = (Array.isArray(v) ? v.map(String) : []).map((x) => normalizar(tituloDeRelacion(x)));
      const b = normalizar(String(q ?? ''));
      if (f.op === 'contiene' || f.op === 'es') return ts.some((t) => t.includes(b));
      if (f.op === 'no_contiene' || f.op === 'no_es') return !ts.some((t) => t.includes(b));
      return true;
    }
    case 'multiseleccion': {
      const arr = Array.isArray(v) ? v.map(String) : [];
      if (f.op === 'contiene' || f.op === 'es') return arr.includes(String(q));
      if (f.op === 'no_contiene' || f.op === 'no_es') return !arr.includes(String(q));
      return true;
    }
    default: {
      const a = normalizar(String(v ?? '')); const b = normalizar(String(q ?? ''));
      if (f.op === 'contiene') return a.includes(b); if (f.op === 'no_contiene') return !a.includes(b);
      if (f.op === 'es') return a === b; if (f.op === 'no_es') return a !== b;
      return true;
    }
  }
}

function comparar(a: unknown, b: unknown, def?: DefProp): number {
  if (vacio(a) && vacio(b)) return 0;
  if (vacio(a)) return 1; // vacíos al final
  if (vacio(b)) return -1;
  if (def?.tipo === 'numero') return Number(a) - Number(b);
  if (def?.tipo === 'casilla') return (a ? 1 : 0) - (b ? 1 : 0);
  if (def?.tipo === 'seleccion' && def.opciones) {
    const i = (x: unknown) => { const k = def.opciones!.findIndex((o) => o.valor === x); return k < 0 ? 999 : k; };
    return i(a) - i(b);
  }
  return String(Array.isArray(a) ? a.join(',') : a).localeCompare(String(Array.isArray(b) ? b.join(',') : b), 'es', { numeric: true, sensitivity: 'base' });
}

export function consultar(def: DefBase, vista: Vista, regs: Pagina[]): Pagina[] {
  const porClave = new Map(def.propiedades.map((p) => [p.clave, p]));
  let out = regs.filter((r) => vista.filtros.every((f) => cumple(r, f, porClave.get(f.clave))));
  const orden = vista.orden.length ? vista.orden : [];
  out = [...out].sort((a, b) => {
    for (const o of orden) {
      const c = comparar(valor(a, o.clave), valor(b, o.clave), porClave.get(o.clave));
      if (c) return o.dir === 'asc' ? c : -c;
    }
    return a.orden - b.orden || a.creadoEn - b.creadoEn;
  });
  return out;
}

/** Grupos para tablero (o tabla agrupada): una columna por opción + "Sin valor". */
export function agrupar(def: DefBase, clave: string | undefined, regs: Pagina[]): { valor: string | null; registros: Pagina[] }[] {
  const prop = def.propiedades.find((p) => p.clave === clave);
  if (!prop) return [{ valor: null, registros: regs }];
  const valores = prop.tipo === 'seleccion' || prop.tipo === 'multiseleccion' ? (prop.opciones ?? []).map((o) => o.valor) : [...new Set(regs.map((r) => String(r.propiedades[prop.clave] ?? '')).filter(Boolean))];
  // valores que no son opciones (escritos desde fuera o páginas de una base-consulta): grupo propio, no «Sin …»
  if (prop.tipo === 'seleccion' || prop.tipo === 'multiseleccion') {
    for (const r of regs) { const x = r.propiedades[prop.clave]; for (const v of (Array.isArray(x) ? x : [x]).map((y) => String(y ?? '')).filter(Boolean)) if (!valores.includes(v)) valores.push(v); }
  }
  const grupos = valores.map((v) => ({ valor: v as string | null, registros: regs.filter((r) => { const x = r.propiedades[prop.clave]; return Array.isArray(x) ? x.map(String).includes(v) : String(x ?? '') === v; }) }));
  const sin = regs.filter((r) => vacio(r.propiedades[prop.clave]));
  return [{ valor: null, registros: sin }, ...grupos];
}

export const OPS: Record<string, { op: Op; label: string; sinValor?: boolean }[]> = {
  texto: [{ op: 'contiene', label: 'contiene' }, { op: 'no_contiene', label: 'no contiene' }, { op: 'es', label: 'es' }, { op: 'vacio', label: 'está vacío', sinValor: true }, { op: 'no_vacio', label: 'no está vacío', sinValor: true }],
  numero: [{ op: 'es', label: '=' }, { op: 'no_es', label: '≠' }, { op: 'mayor', label: '>' }, { op: 'menor', label: '<' }, { op: 'vacio', label: 'está vacío', sinValor: true }, { op: 'no_vacio', label: 'no está vacío', sinValor: true }],
  seleccion: [{ op: 'es', label: 'es' }, { op: 'no_es', label: 'no es' }, { op: 'vacio', label: 'está vacío', sinValor: true }, { op: 'no_vacio', label: 'no está vacío', sinValor: true }],
  multiseleccion: [{ op: 'contiene', label: 'contiene' }, { op: 'no_contiene', label: 'no contiene' }, { op: 'vacio', label: 'está vacío', sinValor: true }, { op: 'no_vacio', label: 'no está vacío', sinValor: true }],
  fecha: [{ op: 'es', label: 'es el' }, { op: 'antes', label: 'antes del' }, { op: 'despues', label: 'después del' }, { op: 'vacio', label: 'está vacía', sinValor: true }, { op: 'no_vacio', label: 'tiene fecha', sinValor: true }],
  casilla: [{ op: 'es', label: 'es' }],
  relacion: [{ op: 'contiene', label: 'contiene' }, { op: 'no_contiene', label: 'no contiene' }, { op: 'vacio', label: 'está vacío', sinValor: true }, { op: 'no_vacio', label: 'no está vacío', sinValor: true }],
  url: [{ op: 'contiene', label: 'contiene' }, { op: 'vacio', label: 'está vacío', sinValor: true }, { op: 'no_vacio', label: 'no está vacío', sinValor: true }],
};

/* ---------------- resúmenes por columna ---------------- */
export type TipoResumen = 'recuento' | 'rellenos' | 'vacios' | 'unicos' | 'suma' | 'media' | 'min' | 'max' | 'marcadas' | 'porcentaje';
export const NOMBRE_RESUMEN: Record<TipoResumen, string> = {
  recuento: 'Recuento', rellenos: 'Con valor', vacios: 'Vacíos', unicos: 'Valores distintos', suma: 'Suma', media: 'Media',
  min: 'Mínimo', max: 'Máximo', marcadas: 'Marcadas', porcentaje: '% marcadas',
};
export function resumenesPara(tipo: TipoProp | 'titulo'): TipoResumen[] {
  switch (tipo) {
    case 'titulo': return ['recuento'];
    case 'numero': return ['suma', 'media', 'min', 'max', 'rellenos', 'vacios'];
    case 'casilla': return ['marcadas', 'porcentaje'];
    case 'fecha': return ['min', 'max', 'rellenos', 'vacios'];
    default: return ['rellenos', 'vacios', 'unicos'];
  }
}

const fmt = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 });

/** Valor del resumen ya formateado para mostrar. */
export function resumir(def: DefProp | undefined, clave: string, tipo: TipoResumen, regs: Pagina[]): string {
  const vals = regs.map((r) => valor(r, clave));
  const llenos = vals.filter((v) => !vacio(v));
  switch (tipo) {
    case 'recuento': return fmt(regs.length);
    case 'rellenos': return fmt(llenos.length);
    case 'vacios': return fmt(regs.length - llenos.length);
    case 'unicos': return fmt(new Set(llenos.flatMap((v) => (Array.isArray(v) ? v.map(String) : [String(v)]))).size);
    case 'marcadas': return fmt(vals.filter((v) => v === true).length);
    case 'porcentaje': return regs.length ? `${fmt((vals.filter((v) => v === true).length / regs.length) * 100)} %` : '—';
  }
  if (def?.tipo === 'fecha') {
    const fs = llenos.map(String).sort();
    if (!fs.length) return '—';
    const f = tipo === 'min' ? fs[0] : fs[fs.length - 1];
    return new Date(f + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  const ns = llenos.map(Number).filter(Number.isFinite);
  if (!ns.length) return '—';
  if (tipo === 'suma') return fmt(ns.reduce((a, b) => a + b, 0));
  if (tipo === 'media') return fmt(ns.reduce((a, b) => a + b, 0) / ns.length);
  if (tipo === 'min') return fmt(Math.min(...ns));
  return fmt(Math.max(...ns));
}
