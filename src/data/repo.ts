// Capa de datos. Las pantallas solo hablan con estas funciones.
// Todo escribe primero en IndexedDB; el motor de sync (replica-backend) subirá los cambios.
import { ulid } from 'ulid';
import { db, type Espacio, type ID, type Pagina } from './db';
import { extraerEnlaces, extraerEtiquetas, fechaISO, fragmento, nombreArchivo, normalizar, renombrarEnlaces } from './text';
import { escribirMd, INTERNAS } from './frontmatter';
import { busqueda } from './search';

const ahora = () => Date.now();

/* ---------------- Espacios ---------------- */
export async function crearEspacio(nombre: string, conEjemplos = true): Promise<Espacio> {
  const e: Espacio = { id: ulid(), nombre: nombre.trim() || 'Mis notas', creadoEn: ahora(), ajustes: { semanaEmpieza: 1 } };
  await db.espacios.add(e);
  if (conEjemplos) {
    const { sembrar } = await import('./seed');
    await sembrar(e.id);
  }
  return e;
}
export const renombrarEspacio = (id: ID, nombre: string) => db.espacios.update(id, { nombre: nombre.trim() || 'Sin nombre' });
export async function borrarEspacio(id: ID) {
  await db.transaction('rw', [db.espacios, db.paginas, db.enlaces, db.etiquetas], async () => {
    await db.paginas.where('espacioId').equals(id).delete();
    await db.enlaces.where('espacioId').equals(id).delete();
    await db.etiquetas.where('espacioId').equals(id).delete();
    await db.espacios.delete(id);
  });
}

/* ---------------- Índices derivados ---------------- */
export async function indexar(p: Pagina) {
  await db.enlaces.where('origenId').equals(p.id).delete();
  await db.etiquetas.where('paginaId').equals(p.id).delete();
  if (p.enPapeleraEn) { busqueda.quitar(p); return; }
  // los [[enlaces]] de las propiedades (relaciones entre bases) cuentan como enlaces: backlinks, grafo y renombrado
  const textoProps = Object.values(p.propiedades).flatMap((v) => (Array.isArray(v) ? v : [v])).filter((v): v is string => typeof v === 'string' && v.includes('[[')).join('\n');
  const enl = extraerEnlaces(p.cuerpo + (textoProps ? '\n' + textoProps : '')).map((r) => ({ espacioId: p.espacioId, origenId: p.id, destinoNorm: normalizar(r.destino), texto: r.texto, ancla: r.ancla, alias: r.alias }));
  if (enl.length) await db.enlaces.bulkAdd(enl);
  const tagsProp = Array.isArray(p.propiedades.tags) ? (p.propiedades.tags as unknown[]).map(String) : [];
  const tags = [...new Set([...extraerEtiquetas(p.cuerpo), ...tagsProp.map((t) => t.replace(/^#/, ''))])];
  if (tags.length) await db.etiquetas.bulkAdd(tags.map((etiqueta) => ({ espacioId: p.espacioId, etiqueta, paginaId: p.id })));
  busqueda.poner(p);
}

export async function reindexarEspacio(espacioId: ID) {
  const ps = await db.paginas.where('espacioId').equals(espacioId).toArray();
  await db.transaction('rw', [db.enlaces, db.etiquetas], async () => {
    for (const p of ps) await indexar(p);
  });
}

/* ---------------- Páginas ---------------- */
export interface NuevaPagina {
  espacioId: ID;
  padreId?: ID | null;
  titulo?: string;
  cuerpo?: string;
  icono?: string;
  propiedades?: Record<string, unknown>;
  esPlantilla?: boolean;
  fechaDiaria?: string | null;
  plantillaId?: ID;
  despuesDe?: ID; // orden: justo después de esta hermana
}

export async function crearPagina(o: NuevaPagina): Promise<Pagina> {
  const padreId = o.padreId ?? null;
  // (IndexedDB no indexa null, así que las hermanas de la raíz se filtran a mano)
  const hermanas = (await db.paginas.where('espacioId').equals(o.espacioId).toArray()).filter((h) => h.padreId === padreId);
  const orden = hermanas.reduce((m, h) => Math.max(m, h.orden), 0) + 1;
  let cuerpo = o.cuerpo ?? '';
  let propiedades = { ...(o.propiedades ?? {}) };
  let icono = o.icono;
  const titulo = (o.titulo ?? '').trim();
  if (o.plantillaId) {
    const t = await db.paginas.get(o.plantillaId);
    if (t) {
      cuerpo = aplicarVariables(t.cuerpo, titulo);
      propiedades = { ...t.propiedades, ...propiedades };
      icono = icono ?? t.icono;
    }
  }
  const p: Pagina = {
    id: ulid(), espacioId: o.espacioId, titulo, tituloNorm: normalizar(titulo), padreId,
    orden, icono, propiedades, cuerpo, esPlantilla: o.esPlantilla ? 1 : 0, fechaDiaria: o.fechaDiaria ?? null,
    favorita: 0, enPapeleraEn: null, creadoEn: ahora(), actualizadoEn: ahora(),
  };
  await db.paginas.add(p);
  await indexar(p);
  return p;
}

export function aplicarVariables(md: string, titulo: string, d = new Date()): string {
  const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return md.replace(/\{\{\s*(fecha|hora|titulo|título)\s*\}\}/gi, (_, v: string) => {
    const k = normalizar(v);
    return k === 'fecha' ? fechaISO(d) : k === 'hora' ? hora : titulo;
  });
}

// Leer y escribir dentro de la misma transacción: si dos cambios llegan a la vez (guardar el cuerpo mientras
// se renombra, por ejemplo), ninguno pisa al otro con una copia vieja de la página.
export async function guardarCuerpo(id: ID, cuerpo: string) {
  await db.transaction('rw', [db.paginas, db.enlaces, db.etiquetas], async () => {
    const p = await db.paginas.get(id);
    if (!p || p.cuerpo === cuerpo) return;
    const n = { ...p, cuerpo, actualizadoEn: ahora() };
    await db.paginas.put(n);
    await indexar(n);
  });
}

export async function actualizarPagina(id: ID, cambios: Partial<Pick<Pagina, 'icono' | 'portada' | 'propiedades' | 'favorita' | 'vistaEn'>>) {
  await db.transaction('rw', [db.paginas, db.enlaces, db.etiquetas], async () => {
    const p = await db.paginas.get(id);
    if (!p) return;
    const n = { ...p, ...cambios, actualizadoEn: cambios.vistaEn && Object.keys(cambios).length === 1 ? p.actualizadoEn : ahora() };
    await db.paginas.put(n);
    if (cambios.propiedades) await indexar(n);
  });
}

/** Renombra y reescribe [[Viejo]] → [[Nuevo]] en todas las páginas que la enlazan. Devuelve cuántas tocó. */
export async function renombrarPagina(id: ID, titulo: string): Promise<number> {
  const p = await db.paginas.get(id);
  if (!p) return 0;
  const nuevo = titulo.trim();
  if (nuevo === p.titulo) return 0;
  let tocadas = 0;
  await db.transaction('rw', [db.paginas, db.enlaces, db.etiquetas], async () => {
    const viejoNorm = p.tituloNorm;
    if (viejoNorm && nuevo) {
      const refs = await db.enlaces.where('[espacioId+destinoNorm]').equals([p.espacioId, viejoNorm]).toArray();
      const origenes = [...new Set(refs.map((r) => r.origenId))].filter((o) => o !== id);
      for (const oid of origenes) {
        const o = await db.paginas.get(oid);
        if (!o) continue;
        const cuerpo = renombrarEnlaces(o.cuerpo, p.titulo, nuevo);
        // también en las propiedades (relaciones: «[[Viejo]]» → «[[Nuevo]]»)
        let propsCambian = false;
        const propiedades = Object.fromEntries(Object.entries(o.propiedades).map(([k, v]) => {
          const cambia = (x: unknown) => { if (typeof x !== 'string' || !x.includes('[[')) return x; const y = renombrarEnlaces(x, p.titulo, nuevo); if (y !== x) propsCambian = true; return y; };
          return [k, Array.isArray(v) ? v.map(cambia) : cambia(v)];
        }));
        if (cuerpo !== o.cuerpo || propsCambian) {
          const n = { ...o, cuerpo, propiedades, actualizadoEn: ahora() };
          await db.paginas.put(n);
          await indexar(n);
          tocadas++;
        }
      }
    }
    const act = (await db.paginas.get(id)) ?? p; // copia fresca: el cuerpo puede haberse guardado mientras tanto
    const n = { ...act, titulo: nuevo, tituloNorm: normalizar(nuevo), cuerpo: renombrarEnlaces(act.cuerpo, p.titulo, nuevo), actualizadoEn: ahora() };
    await db.paginas.put(n);
    await indexar(n);
  });
  return tocadas;
}

export async function descendientes(id: ID): Promise<Pagina[]> {
  const p = await db.paginas.get(id);
  if (!p) return [];
  const todas = await db.paginas.where('espacioId').equals(p.espacioId).toArray();
  const out: Pagina[] = [];
  const cola = [id];
  while (cola.length) {
    const cur = cola.shift()!;
    for (const h of todas) if (h.padreId === cur) { out.push(h); cola.push(h.id); }
  }
  return out;
}

/** Mueve `id` bajo `nuevoPadreId`, en la posición `indice` entre sus hermanas. */
export async function moverPagina(id: ID, nuevoPadreId: ID | null, indice: number): Promise<boolean> {
  if (id === nuevoPadreId) return false;
  const desc = await descendientes(id);
  if (nuevoPadreId && desc.some((d) => d.id === nuevoPadreId)) return false; // no dentro de sí misma
  const p = await db.paginas.get(id);
  if (!p) return false;
  await db.transaction('rw', db.paginas, async () => {
    const hermanas = (await db.paginas.where('espacioId').equals(p.espacioId).toArray())
      .filter((h) => h.padreId === nuevoPadreId && h.id !== id && !h.enPapeleraEn && !h.esPlantilla && !h.fechaDiaria)
      .sort((a, b) => a.orden - b.orden);
    hermanas.splice(Math.max(0, Math.min(indice, hermanas.length)), 0, { ...p, padreId: nuevoPadreId });
    for (let i = 0; i < hermanas.length; i++) {
      const h = hermanas[i];
      if (h.orden !== i + 1 || h.id === id) await db.paginas.update(h.id, { orden: i + 1, padreId: h.id === id ? nuevoPadreId : h.padreId, ...(h.id === id ? { actualizadoEn: ahora() } : {}) });
    }
  });
  return true;
}

export async function duplicarPagina(id: ID): Promise<Pagina | undefined> {
  const p = await db.paginas.get(id);
  if (!p) return;
  const copia = await crearPagina({ espacioId: p.espacioId, padreId: p.padreId, titulo: `${p.titulo} (copia)`, cuerpo: p.cuerpo, icono: p.icono, propiedades: p.propiedades, esPlantilla: !!p.esPlantilla });
  if (p.base) { const c = { ...copia, base: structuredClone(p.base) }; await db.paginas.put(c); return c; }
  return copia;
}

/* ---------------- Papelera ---------------- */
export async function aPapelera(id: ID) {
  const t = ahora();
  const ids = [id, ...(await descendientes(id)).map((d) => d.id)];
  await db.transaction('rw', [db.paginas, db.enlaces, db.etiquetas], async () => {
    for (const i of ids) {
      const p = await db.paginas.get(i);
      if (!p || p.enPapeleraEn) continue;
      const n = { ...p, enPapeleraEn: t };
      await db.paginas.put(n);
      await indexar(n);
    }
  });
  return ids.length;
}

export async function restaurar(id: ID) {
  const p = await db.paginas.get(id);
  if (!p?.enPapeleraEn) return;
  const t = p.enPapeleraEn;
  const ids = [id, ...(await descendientes(id)).filter((d) => d.enPapeleraEn === t).map((d) => d.id)];
  // si su padre sigue en la papelera o ya no existe, vuelve a la raíz
  const padre = p.padreId ? await db.paginas.get(p.padreId) : null;
  await db.transaction('rw', [db.paginas, db.enlaces, db.etiquetas], async () => {
    for (const i of ids) {
      const q = await db.paginas.get(i);
      if (!q) continue;
      const n = { ...q, enPapeleraEn: null, ...(i === id && (!padre || padre.enPapeleraEn) ? { padreId: null } : {}) };
      await db.paginas.put(n);
      await indexar(n);
    }
  });
}

export async function borrarDefinitivo(id: ID) {
  const ids = [id, ...(await descendientes(id)).map((d) => d.id)];
  await db.transaction('rw', [db.paginas, db.enlaces, db.etiquetas], async () => {
    for (const i of ids) {
      await db.enlaces.where('origenId').equals(i).delete();
      await db.etiquetas.where('paginaId').equals(i).delete();
      await db.paginas.delete(i);
    }
  });
}

export async function vaciarPapelera(espacioId: ID, antesDe = Infinity) {
  const ps = (await db.paginas.where('espacioId').equals(espacioId).toArray()).filter((p) => p.enPapeleraEn && p.enPapeleraEn < antesDe);
  for (const p of ps) if (await db.paginas.get(p.id)) await borrarDefinitivo(p.id);
  return ps.length;
}

/** Tarea de arranque: lo que lleva más de 30 días en la papelera se borra. */
export const purgarPapelera = (espacioId: ID) => vaciarPapelera(espacioId, ahora() - 30 * 864e5);

/* ---------------- Enlaces ---------------- */
export async function buscarPorTitulo(espacioId: ID, texto: string, preferirPadre?: ID | null): Promise<Pagina | undefined> {
  const ps = (await db.paginas.where('[espacioId+tituloNorm]').equals([espacioId, normalizar(texto)]).toArray()).filter((p) => !p.enPapeleraEn);
  return ps.find((p) => p.padreId === preferirPadre) ?? ps.sort((a, b) => a.creadoEn - b.creadoEn)[0];
}

export async function resolverEnlace(espacioId: ID, texto: string, desde?: Pagina): Promise<Pagina> {
  return (await buscarPorTitulo(espacioId, texto, desde?.padreId)) ?? crearPagina({ espacioId, titulo: texto });
}

export async function backlinks(p: Pagina) {
  if (!p.tituloNorm) return [];
  const refs = await db.enlaces.where('[espacioId+destinoNorm]').equals([p.espacioId, p.tituloNorm]).toArray();
  const ids = [...new Set(refs.map((r) => r.origenId))].filter((i) => i !== p.id);
  const ps = (await db.paginas.bulkGet(ids)).filter((x): x is Pagina => !!x && !x.enPapeleraEn);
  return ps.map((o) => ({ pagina: o, fragmento: fragmento(o.cuerpo, p.titulo) }));
}

/** Páginas que nombran el título sin enlazarlo. */
export async function menciones(p: Pagina) {
  if (p.titulo.length < 3) return [];
  const todas = await db.paginas.where('espacioId').equals(p.espacioId).toArray();
  const enlazan = new Set((await backlinks(p)).map((b) => b.pagina.id));
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])${normalizar(p.titulo).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}])`, 'u');
  return todas
    .filter((o) => o.id !== p.id && !o.enPapeleraEn && !enlazan.has(o.id) && re.test(normalizar(o.cuerpo.replace(/\[\[[^\]]*\]\]/g, ' '))))
    .map((o) => ({ pagina: o, fragmento: fragmento(o.cuerpo, p.titulo) }));
}

/** Convierte la primera mención sin enlazar en [[enlace]]. */
export async function enlazarMencion(origenId: ID, titulo: string) {
  const o = await db.paginas.get(origenId);
  if (!o) return;
  const re = new RegExp(`(^|[^\\p{L}\\p{N}\\[])(${titulo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?=$|[^\\p{L}\\p{N}\\]])`, 'iu');
  await guardarCuerpo(origenId, o.cuerpo.replace(re, (_, a, b) => `${a}[[${b}]]`));
}

/* ---------------- Notas diarias y plantillas ---------------- */
// Una sola creación a la vez por día y espacio: dos llamadas seguidas (doble clic, dos capturas) comparten la misma nota.
const diariasEnCurso = new Map<string, Promise<Pagina>>();
export function abrirDiaria(espacioId: ID, fecha = fechaISO()): Promise<Pagina> {
  const k = `${espacioId}|${fecha}`;
  const enCurso = diariasEnCurso.get(k);
  if (enCurso) return enCurso;
  const p = (async () => {
    const ya = (await db.paginas.where('[espacioId+fechaDiaria]').equals([espacioId, fecha]).toArray()).find((x) => !x.enPapeleraEn);
    if (ya) return ya;
    const e = await db.espacios.get(espacioId);
    return crearPagina({ espacioId, titulo: fecha, fechaDiaria: fecha, plantillaId: e?.ajustes.plantillaDiariaId, cuerpo: e?.ajustes.plantillaDiariaId ? undefined : '' });
  })().finally(() => diariasEnCurso.delete(k));
  diariasEnCurso.set(k, p);
  return p;
}

/* ---------------- F3 Captura rápida ---------------- */
/** Añade una línea con la hora al final de la nota del día y la devuelve. */
export async function capturar(espacioId: ID, texto: string, cuando = new Date()): Promise<Pagina | null> {
  const t = texto.trim();
  if (!t) return null;
  const d = await abrirDiaria(espacioId, fechaISO(cuando));
  const hh = `${String(cuando.getHours()).padStart(2, '0')}:${String(cuando.getMinutes()).padStart(2, '0')}`;
  const linea = `- ${hh} ${t.split('\n').join('\n  ')}`;
  // leer y añadir en la misma transacción, para que dos capturas seguidas no se pisen
  await db.transaction('rw', [db.paginas, db.enlaces, db.etiquetas], async () => {
    const p = await db.paginas.get(d.id);
    if (!p) return;
    const actual = p.cuerpo.trimEnd();
    const n = { ...p, cuerpo: actual ? `${actual}\n${linea}\n` : `${linea}\n`, actualizadoEn: ahora() };
    await db.paginas.put(n);
    await indexar(n);
  });
  return (await db.paginas.get(d.id)) ?? null;
}

/** Último espacio abierto (o el primero si no hay registro). */
export async function espacioPorDefecto(): Promise<ID | null> {
  const ult = (await db.ajustes.get('ultimo-espacio'))?.valor as ID | undefined;
  if (ult && (await db.espacios.get(ult))) return ult;
  return (await db.espacios.toCollection().first())?.id ?? null;
}
export const recordarEspacio = (esp: ID) => db.ajustes.put({ clave: 'ultimo-espacio', valor: esp });

/* ---------------- Archivos (formato del repo) ---------------- */
export function archivoDe(p: Pagina, tituloEnMeta?: string): string {
  const meta: Record<string, unknown> = { id: p.id };
  if (tituloEnMeta) meta.titulo = tituloEnMeta;
  if (p.icono) meta.icono = p.icono;
  if (p.portada) meta.portada = p.portada;
  if (p.orden) meta.orden = p.orden;
  if (p.esPlantilla) meta.plantilla = true;
  if (p.favorita) meta.favorita = true;
  if (p.base) meta.base = p.base;
  for (const [k, v] of Object.entries(p.propiedades)) if (!(INTERNAS as readonly string[]).includes(k)) meta[k] = v;
  return escribirMd(meta, p.cuerpo);
}

/** Ruta de cada página dentro del repo, calculada desde el árbol. */
export function calcularRutas(espacioId: ID, ps: Pagina[]): Map<ID, string> {
  const base = `espacios/${espacioId}`;
  const porPadre = new Map<ID | null, Pagina[]>();
  for (const p of ps) {
    if (p.enPapeleraEn || p.esPlantilla || p.fechaDiaria) continue;
    const k = p.padreId && ps.some((x) => x.id === p.padreId && !x.enPapeleraEn) ? p.padreId : null;
    porPadre.set(k, [...(porPadre.get(k) ?? []), p]);
  }
  const rutas = new Map<ID, string>();
  const recorrer = (padre: ID | null, carpeta: string) => {
    const usados = new Set<string>();
    for (const p of (porPadre.get(padre) ?? []).sort((a, b) => a.orden - b.orden)) {
      let n = nombreArchivo(p.titulo);
      for (let k = 2; usados.has(normalizar(n)); k++) n = `${nombreArchivo(p.titulo)} (${k})`;
      usados.add(normalizar(n));
      rutas.set(p.id, `${carpeta}/${n}.md`);
      recorrer(p.id, `${carpeta}/${n}`);
    }
  };
  recorrer(null, base);
  for (const p of ps) {
    if (p.enPapeleraEn) rutas.set(p.id, `${base}/_papelera/${p.id}.md`);
    else if (p.esPlantilla) rutas.set(p.id, `${base}/_plantillas/${nombreArchivo(p.titulo)}.md`);
    else if (p.fechaDiaria) rutas.set(p.id, `${base}/_diario/${p.fechaDiaria}.md`);
  }
  return rutas;
}

export interface ArchivoLocal { ruta: string; texto: string; paginaId?: ID; espacioId: ID | '' }

/** Texto de cada archivo del espacio, con la ruta que tendrá en el repo. */
export async function archivosEspacio(espacioId: ID): Promise<ArchivoLocal[]> {
  const e = await db.espacios.get(espacioId);
  const ps = await db.paginas.where('espacioId').equals(espacioId).toArray();
  const rutas = calcularRutas(espacioId, ps);
  const out: ArchivoLocal[] = ps.map((p) => {
    const ruta = rutas.get(p.id)!;
    let texto: string;
    if (p.enPapeleraEn) {
      texto = escribirMd({ id: p.id, papelera: new Date(p.enPapeleraEn).toISOString(), titulo_original: p.titulo, padre: p.padreId ?? undefined }, p.cuerpo);
    } else {
      const base = ruta.slice(ruta.lastIndexOf('/') + 1, -3);
      // si el nombre de archivo no coincide con el título (caracteres prohibidos, duplicado), el título va en el frontmatter
      texto = archivoDe(p, !p.fechaDiaria && base !== p.titulo ? p.titulo : undefined);
    }
    return { ruta, texto, paginaId: p.id, espacioId };
  });
  out.push({ ruta: `espacios/${espacioId}/espacio.json`, texto: JSON.stringify({ nombre: e?.nombre, ajustes: e?.ajustes }, null, 2) + '\n', espacioId });
  return out;
}

/** Todos los archivos que la app gestiona en el repo de datos. */
export async function archivosTodos(): Promise<ArchivoLocal[]> {
  const es = await db.espacios.toArray();
  const out: ArchivoLocal[] = [];
  for (const e of es) out.push(...(await archivosEspacio(e.id)));
  out.push({ ruta: '.app/config.json', texto: JSON.stringify({ formato: 1, espacios: es.map((e) => ({ id: e.id, nombre: e.nombre })) }, null, 2) + '\n', espacioId: '' });
  const pub = (await db.ajustes.get('publicaciones'))?.valor ?? [];
  out.push({ ruta: '.app/publicaciones.json', texto: JSON.stringify(pub, null, 2) + '\n', espacioId: '' });
  return out;
}

/** Guarda una página que viene de la sincronización (sin tocar actualizadoEn) y reindexa. */
export async function ponerPagina(p: Pagina) {
  await db.paginas.put(p);
  await indexar(p);
}

export async function exportarZip(espacioId: ID): Promise<Blob> {
  const { zipSync, strToU8 } = await import('fflate');
  const files = await archivosEspacio(espacioId);
  const e = await db.espacios.get(espacioId);
  const raiz = nombreArchivo(e?.nombre ?? 'notas');
  const z: Record<string, Uint8Array> = {};
  for (const f of files) z[`${raiz}/${f.ruta.replace(`espacios/${espacioId}/`, '')}`] = strToU8(f.texto);
  return new Blob([zipSync(z).slice()], { type: 'application/zip' });
}
