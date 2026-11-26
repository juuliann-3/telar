// F4: convierte un export «Markdown y CSV» de una app de bloques al formato de Telar, antes de importarlo.
//
// Cómo viene ese export:
//   «Proyecto 1a2b…(32 hex).md»          una página; su primera línea es «# Título»
//   «Proyecto 1a2b….md» + «Proyecto 1a2b…/»  la carpeta lleva sus subpáginas
//   «Tareas 9f8e….csv» (+ «Tareas 9f8e…_all.csv») + «Tareas 9f8e…/»  una base: el CSV trae las columnas y cada fila es un .md de la carpeta
//   las filas .md empiezan con «# Título», luego líneas «Columna: valor», una línea en blanco y el cuerpo
//   los enlaces internos son «[texto](Otra%20pagina%201a2b….md)»
//
// Salida: archivos .md con frontmatter de Telar (titulo, base, propiedades), que importarBoveda ya sabe anidar.
import { ulid } from 'ulid';
import { escribirMd, INTERNAS } from './frontmatter';
import { normalizar } from './text';
import type { DefBase, DefProp, Opcion, TipoProp } from './bases';
import type { ArchivoImport } from './importar';
import type { PillColor } from '../ui/base';

const ID = /\s+[0-9a-f]{32}(?=(_all)?(\.(md|csv))?$)/i;
const COLORES: PillColor[] = ['gray', 'blue', 'green', 'yellow', 'orange', 'red', 'purple', 'pink', 'brown'];
const RESERVADAS = new Set<string>([...INTERNAS, 'tags']);

/** ¿Parece un export con ids de 32 caracteres en los nombres? */
export const esExportBloques = (archivos: { ruta: string }[]) =>
  archivos.filter((a) => /\.(md|csv)$/i.test(a.ruta)).some((a) => a.ruta.split('/').some((seg) => ID.test(seg)));

const sinId = (seg: string) => seg.replace(ID, '').replace(/_all(?=\.csv$)/i, '');
const nombreSeguro = (t: string) => t.replace(/[\\/:*?"<>|#^[\]]/g, ' ').replace(/\s+/g, ' ').trim() || 'Sin título';

/* ---------------- CSV ---------------- */
export function leerCsv(texto: string): string[][] {
  const t = texto.replace(/^﻿/, '');
  const filas: string[][] = [];
  let fila: string[] = [], campo = '', comillas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else comillas = false; }
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ',') { fila.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      fila.push(campo); campo = '';
      if (fila.some((x) => x !== '')) filas.push(fila);
      fila = [];
    } else campo += c;
  }
  fila.push(campo);
  if (fila.some((x) => x !== '')) filas.push(fila);
  return filas;
}

/* ---------------- tipos y valores ---------------- */
const MESES: Record<string, number> = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
const dos = (n: number) => String(n).padStart(2, '0');
/** «November 3, 2026», «November 3, 2026 9:30 AM», «3 de noviembre de 2026», «2026/11/03», «2026-11-03», rangos «A → B» (se toma A). */
export function aFechaISO(v: string): string | null {
  const s = v.split('→')[0].replace(/^@/, '').trim();
  let m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${dos(+m[2])}-${dos(+m[3])}`;
  m = /^([A-Za-zÀ-ÿ]+)\s+(\d{1,2}),\s*(\d{4})/.exec(s);
  if (m && MESES[m[1].toLowerCase()]) return `${m[3]}-${dos(MESES[m[1].toLowerCase()])}-${dos(+m[2])}`;
  m = /^(\d{1,2})\s+de\s+([a-zà-ÿ]+)\s+de\s+(\d{4})/i.exec(s);
  if (m && MESES[m[2].toLowerCase()]) return `${m[3]}-${dos(MESES[m[2].toLowerCase()])}-${dos(+m[1])}`;
  return null;
}
const esNumero = (v: string) => /^-?\d+([.,]\d+)?$/.test(v.trim());
const esCasilla = (v: string) => /^(yes|no|sí|si|true|false)$/i.test(v.trim());
const esUrl = (v: string) => /^https?:\/\/\S+$/.test(v.trim());
const trozos = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);

export function inferirTipo(nombre: string, valores: string[]): TipoProp {
  const vs = valores.map((v) => v.trim()).filter(Boolean);
  if (!vs.length) return 'texto';
  if (/^(created|last edited|creado|última edición)/i.test(nombre) && vs.every((v) => aFechaISO(v))) return 'fecha';
  if (vs.every(esCasilla)) return 'casilla';
  if (vs.every(esNumero)) return 'numero';
  if (vs.every((v) => aFechaISO(v))) return 'fecha';
  if (vs.every(esUrl)) return 'url';
  const largos = vs.some((v) => v.length > 40);
  if (!largos && vs.some((v) => v.includes(','))) {
    const ts = vs.flatMap(trozos);
    const distintos = new Set(ts);
    if (distintos.size <= 20 && ts.length >= distintos.size * 1.5) return 'multiseleccion';
  }
  const distintos = new Set(vs);
  if (!largos && distintos.size <= 12 && (vs.length >= distintos.size * 2 || distintos.size <= 4)) return 'seleccion';
  return 'texto';
}

function convertir(tipo: TipoProp, v: string): unknown {
  const s = v.trim();
  if (!s) return undefined;
  switch (tipo) {
    case 'numero': return Number(s.replace(',', '.'));
    case 'casilla': return /^(yes|sí|si|true)$/i.test(s) || undefined;
    case 'fecha': return aFechaISO(s) ?? s;
    case 'multiseleccion': return trozos(s);
    default: return s;
  }
}

/* ---------------- conversión ---------------- */
interface Base { carpeta: string; titulo: string; cabecera: string[]; filas: string[][]; def: DefBase; claves: string[] }

/** Quita los ids de las rutas manteniendo emparejados «X id.md», «X id/» y «X id.csv», y numerando si dos quedan iguales. */
function crearLimpiador() {
  const porTallo = new Map<string, string>(); // tallo original (ruta sin extensión ni _all) → tallo limpio
  const usados = new Set<string>();
  const tallo = (orig: string): string => {
    const ya = porTallo.get(orig);
    if (ya !== undefined) return ya;
    const i = orig.lastIndexOf('/');
    const padre = i >= 0 ? tallo(orig.slice(0, i)) : '';
    const base = nombreSeguro(sinId(orig.slice(i + 1)));
    let nombre = base, n = 1;
    while (usados.has(`${padre}/${nombre}`.toLowerCase())) nombre = `${base} (${++n})`;
    usados.add(`${padre}/${nombre}`.toLowerCase());
    const limpio = padre ? `${padre}/${nombre}` : nombre;
    porTallo.set(orig, limpio);
    return limpio;
  };
  return (ruta: string): string => {
    const m = /^(.*?)(_all)?(\.[a-z0-9]+)?$/i.exec(ruta)!;
    const ext = m[3] ?? '';
    const esNota = /^\.(md|csv)$/i.test(ext);
    if (!esNota) { const i = ruta.lastIndexOf('/'); return i >= 0 ? `${tallo(ruta.slice(0, i))}/${ruta.slice(i + 1)}` : ruta; }
    return tallo(m[1]) + ext.toLowerCase();
  };
}

export function convertirExportBloques(entrada: ArchivoImport[]): { archivos: ArchivoImport[]; bases: number; registros: number } {
  const limpiarRuta = crearLimpiador();
  const csvs = entrada.filter((a) => /\.csv$/i.test(a.ruta));
  const mds = entrada.filter((a) => /\.md$/i.test(a.ruta));
  const otros = entrada.filter((a) => !/\.(md|csv)$/i.test(a.ruta));

  // 1. bases: un CSV por base (si hay «_all.csv», ese manda: trae todas las filas)
  const bases = new Map<string, Base>(); // carpeta limpia (ruta sin .csv) → base
  for (const c of [...csvs].sort((a, b) => Number(/_all\.csv$/i.test(a.ruta)) - Number(/_all\.csv$/i.test(b.ruta)))) {
    const filas = leerCsv(c.texto);
    if (!filas.length) continue;
    const [cabecera, ...datos] = filas;
    const carpeta = limpiarRuta(c.ruta).replace(/\.csv$/i, '');
    const titulo = carpeta.split('/').pop()!;
    const usadas = new Set<string>();
    const claves = cabecera.map((h, i) => {
      if (i === 0) return '__titulo';
      let k = normalizar(h).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `col${i}`;
      if (RESERVADAS.has(k)) k += '_';
      while (usadas.has(k)) k += '_';
      usadas.add(k);
      return k;
    });
    const propiedades: DefProp[] = cabecera.slice(1).map((h, j) => {
      const i = j + 1;
      const tipo = inferirTipo(h, datos.map((f) => f[i] ?? ''));
      const p: DefProp = { clave: claves[i], nombre: h.trim() || `Columna ${i}`, tipo };
      if (tipo === 'seleccion' || tipo === 'multiseleccion') {
        const vals = [...new Set(datos.flatMap((f) => (tipo === 'multiseleccion' ? trozos(f[i] ?? '') : [(f[i] ?? '').trim()]).filter(Boolean)))];
        p.opciones = vals.map((valor, n): Opcion => ({ valor, color: COLORES[n % COLORES.length] }));
      }
      return p;
    });
    const vistas: DefBase['vistas'] = [{ id: 'v' + ulid().slice(-6), nombre: 'Tabla', tipo: 'tabla', filtros: [], orden: [] }];
    const sel = propiedades.find((p) => p.tipo === 'seleccion');
    if (sel) vistas.push({ id: 'v' + ulid().slice(-6), nombre: 'Tablero', tipo: 'tablero', filtros: [], orden: [], agruparPor: sel.clave });
    const fecha = propiedades.find((p) => p.tipo === 'fecha' && !/^(created|last edited)/i.test(p.nombre));
    if (fecha) vistas.push({ id: 'v' + ulid().slice(-6), nombre: 'Calendario', tipo: 'calendario', filtros: [], orden: [], propiedadFecha: fecha.clave });
    bases.set(carpeta, { carpeta, titulo, cabecera, filas: datos, def: { propiedades, vistas }, claves });
  }

  // 2. títulos reales de cada .md (la línea «# Título»), para reescribir enlaces
  const tituloDe = new Map<string, string>(); // ruta original (decodificada) → título
  const salidaDe = new Map<string, string>(); // ruta original → ruta limpia de salida
  const titulos = new Map<string, number>(); // para evitar dos archivos con la misma ruta
  for (const a of mds) {
    const primera = /^﻿?#\s+(.+)$/m.exec(a.texto.split('\n').find((l) => l.trim()) ?? '');
    const limpia = limpiarRuta(a.ruta);
    const titulo = (primera?.[1] ?? limpia.split('/').pop()!.replace(/\.md$/i, '')).trim();
    let salida = limpia.replace(/[^/]+$/, `${nombreSeguro(titulo)}.md`);
    const n = titulos.get(salida.toLowerCase()) ?? 0;
    titulos.set(salida.toLowerCase(), n + 1);
    if (n) salida = salida.replace(/\.md$/, ` (${n + 1}).md`);
    tituloDe.set(a.ruta, titulo);
    salidaDe.set(a.ruta, salida);
  }
  for (const b of bases.values()) tituloDe.set(b.carpeta + '.csv', b.titulo);
  for (const c of csvs) { const b = bases.get(limpiarRuta(c.ruta).replace(/\.csv$/i, '')); if (b) tituloDe.set(c.ruta, b.titulo); }

  const enlace = (desde: string, url: string): string | null => {
    let destino: string;
    try { destino = decodeURIComponent(url.split('#')[0]); } catch { destino = url; }
    if (/^[a-z]+:/i.test(destino) || !/\.(md|csv)$/i.test(destino)) return null;
    const base = desde.includes('/') ? desde.slice(0, desde.lastIndexOf('/') + 1) : '';
    const partes: string[] = [];
    for (const p of (base + destino).split('/')) { if (p === '..') partes.pop(); else if (p && p !== '.') partes.push(p); }
    const abs = partes.join('/');
    const t = tituloDe.get(abs) ?? (/\.csv$/i.test(abs) ? tituloDe.get(limpiarRuta(abs)) : undefined);
    return t ?? sinId(abs.split('/').pop()!).replace(/\.(md|csv)$/i, '');
  };

  // 3. cada .md → .md de Telar
  let registros = 0;
  // filas del CSV por título, en orden: si dos filas se llaman igual, cada .md se queda con la siguiente libre
  const colas = new Map<Base, Map<string, string[][]>>();
  for (const b of bases.values()) {
    const m = new Map<string, string[][]>();
    for (const f of b.filas) { const k = normalizar(f[0] ?? ''); m.set(k, [...(m.get(k) ?? []), f]); }
    colas.set(b, m);
  }
  const usadas = new Map<Base, Map<string, number>>(); // cuántas filas de cada título tienen ya su .md
  const out: ArchivoImport[] = [];
  for (const a of mds) {
    const limpia = limpiarRuta(a.ruta);
    const carpeta = limpia.includes('/') ? limpia.slice(0, limpia.lastIndexOf('/')) : '';
    const titulo = tituloDe.get(a.ruta)!;
    let lineas = a.texto.replace(/^﻿/, '').split('\n');
    const iTit = lineas.findIndex((l) => l.trim());
    if (iTit >= 0 && /^#\s+/.test(lineas[iTit])) lineas = lineas.slice(iTit + 1);
    const meta: Record<string, unknown> = { titulo };
    const base = bases.get(carpeta);
    if (base) {
      // fila de una base: propiedades desde el CSV (y si no está, desde el bloque «Columna: valor»)
      registros++;
      const cola = colas.get(base)!.get(normalizar(titulo)) ?? [];
      const u = usadas.get(base) ?? new Map<string, number>(); usadas.set(base, u);
      const n = u.get(normalizar(titulo)) ?? 0; u.set(normalizar(titulo), n + 1);
      const fila = cola[n];
      const bloque = new Map<string, string>();
      let i = 0;
      while (i < lineas.length && !lineas[i].trim()) i++;
      while (i < lineas.length) {
        const m = /^([^:]{1,60}):\s?(.*)$/.exec(lineas[i]);
        if (!m || !base.cabecera.some((h) => h.trim() === m[1].trim())) break;
        bloque.set(m[1].trim(), m[2]); i++;
      }
      if (bloque.size) lineas = lineas.slice(i);
      base.def.propiedades.forEach((p, j) => {
        const crudo = fila?.[j + 1] ?? bloque.get(base.cabecera[j + 1]?.trim() ?? '') ?? '';
        const v = convertir(p.tipo, crudo);
        if (v !== undefined && !(Array.isArray(v) && !v.length)) meta[p.clave] = v;
      });
    }
    const def = bases.get(limpia.replace(/\.md$/i, ''));
    if (def) meta.base = def.def; // una página con el mismo nombre que una base: es la base
    const cuerpo = lineas.join('\n').replace(/^\s+/, '')
      .replace(/(!?)\[([^\]]*)\]\(([^)]+)\)/g, (todo, img: string, texto: string, url: string) => {
        if (img) return todo;
        const t = enlace(a.ruta, url.trim());
        if (!t) return todo;
        return texto && normalizar(texto) !== normalizar(t) ? `[[${t}|${texto}]]` : `[[${t}]]`;
      });
    out.push({ ruta: salidaDe.get(a.ruta)!, texto: escribirMd(meta, cuerpo) });
  }

  // 4. bases sin página propia → su página; filas del CSV sin .md → registros
  for (const b of bases.values()) {
    const ruta = `${b.carpeta}.md`;
    if (!out.some((o) => o.ruta === ruta)) out.push({ ruta, texto: escribirMd({ titulo: b.titulo, base: b.def }, '') });
    const vistas = new Map<string, number>();
    for (const f of b.filas) {
      const t = (f[0] ?? '').trim();
      const k = normalizar(t);
      const i = (vistas.get(k) ?? 0) + 1; vistas.set(k, i);
      if (!t || i <= (usadas.get(b)?.get(k) ?? 0)) continue; // esa fila ya tiene su .md
      const meta: Record<string, unknown> = { titulo: t };
      b.def.propiedades.forEach((p, j) => { const v = convertir(p.tipo, f[j + 1] ?? ''); if (v !== undefined && !(Array.isArray(v) && !v.length)) meta[p.clave] = v; });
      out.push({ ruta: `${b.carpeta}/${nombreSeguro(t)}.md`, texto: escribirMd(meta, '') });
      registros++;
    }
  }
  return { archivos: [...out, ...otros.map((o) => ({ ...o, ruta: limpiarRuta(o.ruta) }))], bases: bases.size, registros };
}
