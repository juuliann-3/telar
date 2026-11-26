// S25 Importar una bóveda (carpeta de .md) o un .zip (también el que exporta esta app).
// Carpetas → páginas anidadas; frontmatter → propiedades; los [[enlaces]] siguen funcionando porque
// el título de cada página es el nombre de su archivo, como en cualquier editor de Markdown.
import { ulid } from 'ulid';
import { db, type Espacio, type ID, type Pagina } from './db';
import { leerMd, INTERNAS } from './frontmatter';
import { reindexarEspacio } from './repo';
import { normalizar } from './text';
import type { DefBase } from './bases';
import { convertirExportBloques, esExportBloques } from './exportBloques';

export interface ArchivoImport { ruta: string; texto: string }
export interface InformeImport { espacioId: ID; paginas: number; carpetas: number; plantillas: number; diarias: number; omitidos: string[]; ocultos: number; bases?: number; registros?: number }

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const esCarpetaDiario = (c: string) => /^(_diario|daily|daily notes|diario|diarias|journal|notas diarias)$/i.test(c.split('/').pop() ?? '');

export async function importarBoveda(nombre: string, entrada: ArchivoImport[] | { ruta: string; binario: true }[], archivosNoTexto: string[] = []): Promise<InformeImport> {
  const todos = entrada as ArchivoImport[];
  // 1. limpiar rutas: barras, carpeta raíz común, ocultos (cualquier carpeta o archivo que empiece por punto: configuración del editor, .trash, .git)
  const limpia = (r: string) => r.replace(/\\/g, '/').replace(/^\/+/, '');
  let rutas = todos.map((a) => ({ ...a, ruta: limpia(a.ruta) }));
  // F4: export «Markdown y CSV» con ids en los nombres → formato propio (bases, registros, enlaces [[ ]])
  let extra: { bases: number; registros: number } | null = null;
  if (esExportBloques(rutas)) {
    const c = convertirExportBloques(rutas);
    rutas = c.archivos; extra = { bases: c.bases, registros: c.registros };
    archivosNoTexto = archivosNoTexto.map((r) => convertirExportBloques([{ ruta: limpia(r), texto: '' }]).archivos[0]?.ruta ?? r);
  }
  archivosNoTexto = archivosNoTexto.map(limpia);
  const todasRutas = [...rutas.map((a) => a.ruta), ...archivosNoTexto];
  const primeros = new Set(todasRutas.map((r) => r.split('/')[0]));
  if (primeros.size === 1 && todasRutas.every((r) => r.includes('/'))) {
    const quitar = (r: string) => r.slice(r.indexOf('/') + 1);
    rutas = rutas.map((a) => ({ ...a, ruta: quitar(a.ruta) }));
    archivosNoTexto = archivosNoTexto.map(quitar);
  }
  // si es un export de esta app, viene con espacio.json en la raíz
  const ocultoRe = /(^|\/)\.[^/]+/;
  const ocultos = rutas.filter((a) => ocultoRe.test(a.ruta)).length + archivosNoTexto.filter((r) => ocultoRe.test(r)).length;
  rutas = rutas.filter((a) => !ocultoRe.test(a.ruta));
  const md = rutas.filter((a) => /\.md$/i.test(a.ruta) && !a.ruta.startsWith('_papelera/'));
  const omitidos = [...rutas.filter((a) => !/\.md$/i.test(a.ruta) && a.ruta !== 'espacio.json' && !(extra && /\.csv$/i.test(a.ruta))).map((a) => a.ruta), ...archivosNoTexto.filter((r) => !ocultoRe.test(r))];

  // nombre: el que trae el export de esta app, o la carpeta raíz, o el que se pasó (nombre del archivo)
  const raiz = primeros.size === 1 && todasRutas.every((r) => r.includes('/')) ? [...primeros][0] : '';
  const esp: Espacio = { id: ulid(), nombre: (raiz || nombre).trim() || 'Importado', creadoEn: Date.now(), ajustes: { semanaEmpieza: 1 } };
  let plantillaDiariaVieja: string | undefined;
  const cfg = rutas.find((a) => a.ruta === 'espacio.json');
  if (cfg) { try { const j = JSON.parse(cfg.texto) as { nombre?: string; ajustes?: Espacio['ajustes'] }; if (j.nombre) esp.nombre = j.nombre; if (j.ajustes) { plantillaDiariaVieja = j.ajustes.plantillaDiariaId; esp.ajustes = { ...esp.ajustes, ...j.ajustes, baseEventosId: undefined, plantillaDiariaId: undefined }; } } catch { /* */ } }

  // 2. una página por archivo .md
  const ahora = Date.now();
  const paginas = new Map<string, Pagina>(); // ruta sin .md → página
  let plantillas = 0, diarias = 0;
  const idsViejos = new Map<string, string>(); // id del archivo (frontmatter) → id nuevo en esta copia
  for (const a of md.sort((x, y) => x.ruta.localeCompare(y.ruta, 'es', { numeric: true }))) {
    const sinExt = a.ruta.replace(/\.md$/i, '');
    const carpeta = sinExt.includes('/') ? sinExt.slice(0, sinExt.lastIndexOf('/')) : '';
    const nombreArch = sinExt.slice(sinExt.lastIndexOf('/') + 1);
    const { meta, cuerpo } = leerMd(a.texto);
    const titulo = typeof meta.titulo === 'string' ? meta.titulo : nombreArch;
    const esPlantilla = carpeta === '_plantillas' || /^(templates|plantillas)$/i.test(carpeta) || meta.plantilla === true;
    const fechaDiaria = FECHA.test(nombreArch) && (esCarpetaDiario(carpeta) || carpeta === '') && !esPlantilla ? nombreArch : null;
    if (esPlantilla) plantillas++;
    if (fechaDiaria) diarias++;
    const propiedades = Object.fromEntries(Object.entries(meta).filter(([k]) => !(INTERNAS as readonly string[]).includes(k)));
    const idNuevo = ulid();
    if (typeof meta.id === 'string') idsViejos.set(meta.id, idNuevo);
    paginas.set(sinExt, {
      id: idNuevo, espacioId: esp.id, titulo, tituloNorm: normalizar(titulo), padreId: null,
      orden: typeof meta.orden === 'number' ? meta.orden : paginas.size + 1,
      icono: typeof meta.icono === 'string' ? meta.icono : undefined, portada: typeof meta.portada === 'string' ? meta.portada : undefined, propiedades, cuerpo: cuerpo.replace(/\s+$/, ''),
      esPlantilla: esPlantilla ? 1 : 0, fechaDiaria, favorita: meta.favorita ? 1 : 0, enPapeleraEn: null,
      creadoEn: ahora, actualizadoEn: ahora,
      ...(meta.base && typeof meta.base === 'object' ? { base: meta.base as DefBase } : {}),
    });
  }

  // 3. carpetas → página madre: «A.md» junto a «A/», o «A/A.md» (folder notes), o una página nueva vacía
  let carpetas = 0;
  const madreDe = (carpeta: string): Pagina | null => {
    if (!carpeta || carpeta === '_plantillas' || esCarpetaDiario(carpeta) || /^(templates|plantillas)$/i.test(carpeta)) return null;
    const hermana = paginas.get(carpeta);
    if (hermana) return hermana;
    const nombreC = carpeta.slice(carpeta.lastIndexOf('/') + 1);
    const interna = paginas.get(`${carpeta}/${nombreC}`);
    if (interna) { paginas.delete(`${carpeta}/${nombreC}`); paginas.set(carpeta, interna); return interna; }
    const nueva: Pagina = {
      id: ulid(), espacioId: esp.id, titulo: nombreC, tituloNorm: normalizar(nombreC), padreId: null, orden: 0, icono: '📁',
      propiedades: {}, cuerpo: '', esPlantilla: 0, fechaDiaria: null, favorita: 0, enPapeleraEn: null, creadoEn: ahora, actualizadoEn: ahora,
    };
    paginas.set(carpeta, nueva);
    carpetas++;
    return nueva;
  };
  // procesar de menos a más profundo para que las madres existan antes
  const claves = [...paginas.keys()].sort((a, b) => a.split('/').length - b.split('/').length);
  for (const k of claves) {
    const p = paginas.get(k);
    if (!p) continue;
    const carpeta = k.includes('/') ? k.slice(0, k.lastIndexOf('/')) : '';
    let m = madreDe(carpeta);
    if (m === p) { const c2 = carpeta.includes('/') ? carpeta.slice(0, carpeta.lastIndexOf('/')) : ''; m = madreDe(c2); }
    // las carpetas creadas también necesitan su madre
    let cur: string = carpeta;
    while (cur.includes('/')) {
      const sub = paginas.get(cur); const sup = cur.slice(0, cur.lastIndexOf('/'));
      const msup = madreDe(sup);
      if (sub && msup && sub !== msup && !sub.padreId) sub.padreId = msup.id;
      cur = sup;
    }
    if (m && m !== p) p.padreId = m.id;
  }
  // las bases guardan ids de otras páginas (destino de una relación, «dentro de» de una consulta, plantilla de registros):
  // en la copia tienen que apuntar a las páginas de la copia, no a las del espacio de origen
  const remap = (id?: string) => (id ? idsViejos.get(id) ?? id : id);
  for (const p of paginas.values()) {
    if (!p.base) continue;
    p.base = {
      ...p.base,
      propiedades: p.base.propiedades.map((d) => (d.baseDestino ? { ...d, baseDestino: remap(d.baseDestino) } : d)),
      ...(p.base.plantilla ? { plantilla: remap(p.base.plantilla) } : {}),
      ...(p.base.origen ? { origen: { ...p.base.origen, ...(p.base.origen.dentroDe ? { dentroDe: remap(p.base.origen.dentroDe) } : {}) } } : {}),
    };
  }

  if (plantillaDiariaVieja && idsViejos.has(plantillaDiariaVieja)) esp.ajustes.plantillaDiariaId = idsViejos.get(plantillaDiariaVieja);

  // orden alfabético entre hermanas (las carpetas primero, como en un explorador de archivos)
  const porPadre = new Map<string, Pagina[]>();
  for (const p of paginas.values()) porPadre.set(p.padreId ?? '', [...(porPadre.get(p.padreId ?? '') ?? []), p]);
  for (const hs of porPadre.values()) {
    hs.sort((a, b) => (a.orden && b.orden && a.orden !== b.orden ? a.orden - b.orden : 0) || a.titulo.localeCompare(b.titulo, 'es', { numeric: true }));
    hs.forEach((h, i) => { h.orden = i + 1; });
  }

  await db.transaction('rw', db.espacios, db.paginas, async () => {
    await db.espacios.add(esp);
    await db.paginas.bulkAdd([...paginas.values()]);
  });
  await reindexarEspacio(esp.id);
  return { espacioId: esp.id, paginas: paginas.size - carpetas, carpetas, plantillas, diarias, omitidos, ocultos, ...(extra ?? {}) };
}

/** Lee un .zip en el navegador y separa texto (.md, .csv, .json) de lo demás. Abre también los .zip de dentro (los exports grandes vienen partidos en varios). */
export async function leerZip(datos: Uint8Array, nivel = 0): Promise<{ archivos: ArchivoImport[]; otros: string[] }> {
  const { unzipSync, strFromU8 } = await import('fflate');
  const z = unzipSync(datos);
  const archivos: ArchivoImport[] = []; const otros: string[] = [];
  for (const [ruta, bytes] of Object.entries(z)) {
    if (ruta.endsWith('/') || ruta.startsWith('__MACOSX/')) continue;
    if (/\.(md|csv|json)$/i.test(ruta)) archivos.push({ ruta, texto: strFromU8(bytes) });
    else if (/\.zip$/i.test(ruta) && nivel < 2) { const d = await leerZip(bytes, nivel + 1); archivos.push(...d.archivos); otros.push(...d.otros); }
    else otros.push(ruta);
  }
  return { archivos, otros };
}
