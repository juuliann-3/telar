// Motor de sincronización: IndexedDB ⇄ repo privado de GitHub.
//  1. Bajar: lo que cambió en el repo desde la última vez se aplica en local; si también cambió en local, fusión a tres bandas.
//  2. Subir: lo que difiere del repo va en UN commit; la rama solo avanza si nadie subió nada entre medias (si no, se repite).
import { merge } from 'node-diff3';
import { ulid } from 'ulid';
import { db, type ArchivoSync, type Espacio, type ID, type Pagina } from '../data/db';
import { leerMd, INTERNAS } from '../data/frontmatter';
import { archivosTodos, ponerPagina, type ArchivoLocal } from '../data/repo';
import { normalizar } from '../data/text';
import { ErrorGitHub, GitHub, shaBlob } from './github';

export interface ConfigSync { repo: string; token: string; dispositivo?: string; publico?: string }
export interface Resultado { subidos: number; bajados: number; conflictos: string[]; commit?: string }

/** Forma de los slugs que genera la app (slugDe). Todo lo demás se descarta. */
export const SLUG_OK = /^[a-z0-9-]{1,64}$/;
export interface PublicacionGuardada { paginaId: ID; slug: string; titulo: string; subpaginas: boolean; publicadaEn: number; por?: ID }
/** La lista de publicaciones llega del repo de datos, que puede escribir otra persona o dispositivo:
 *  solo se aceptan entradas con la forma que genera la app (el slug acaba en HTML publicado y en rutas de la API). */
export function publicacionesValidas(v: unknown): PublicacionGuardada[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is PublicacionGuardada => !!x && typeof x === 'object'
    && typeof x.paginaId === 'string' && typeof x.slug === 'string' && SLUG_OK.test(x.slug)
    && typeof x.titulo === 'string' && typeof x.subpaginas === 'boolean' && typeof x.publicadaEn === 'number'
    && (x.por === undefined || typeof x.por === 'string'));
}

const GESTIONADO = (p: string) => p.startsWith('espacios/') || p === '.app/config.json' || p === '.app/publicaciones.json';

export async function leerConfig(): Promise<ConfigSync | null> {
  const g = (await db.ajustes.get('github'))?.valor as Partial<ConfigSync> | undefined;
  const t = (await db.ajustes.get('github-token'))?.valor as string | undefined;
  return g?.repo && t ? { repo: g.repo, token: t, dispositivo: g.dispositivo, publico: g.publico } : null;
}

/* ---------- interpretar un archivo del repo como página ---------- */
function partesRuta(ruta: string) {
  const m = /^espacios\/([^/]+)\/(.+)$/.exec(ruta);
  if (!m) return null;
  const rel = m[2];
  const nombre = rel.slice(rel.lastIndexOf('/') + 1).replace(/\.md$/, '');
  const carpeta = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '';
  return { esp: m[1], rel, nombre, carpeta };
}

function paginaDeArchivo(ruta: string, texto: string, idPorRuta: Map<string, ID>, previa?: Pagina): Pagina {
  const pr = partesRuta(ruta)!;
  const { meta, cuerpo } = leerMd(texto);
  const id = typeof meta.id === 'string' && meta.id ? meta.id : previa?.id ?? ulid();
  const propiedades = Object.fromEntries(Object.entries(meta).filter(([k]) => !(INTERNAS as readonly string[]).includes(k)));
  const base: Pagina = {
    id, espacioId: pr.esp, titulo: '', tituloNorm: '', padreId: null, orden: typeof meta.orden === 'number' ? meta.orden : 0,
    icono: typeof meta.icono === 'string' ? meta.icono : undefined, portada: typeof meta.portada === 'string' ? meta.portada : undefined, propiedades, cuerpo: cuerpo.replace(/\n$/, ''),
    esPlantilla: 0, fechaDiaria: null, favorita: meta.favorita ? 1 : 0, enPapeleraEn: null,
    ...(meta.base && typeof meta.base === 'object' ? { base: meta.base as Pagina['base'] } : {}),
    creadoEn: previa?.creadoEn ?? Date.now(), actualizadoEn: previa && previa.cuerpo === cuerpo.replace(/\n$/, '') ? previa.actualizadoEn : Date.now(), vistaEn: previa?.vistaEn,
  };
  if (pr.carpeta === '_papelera') {
    base.titulo = String(meta.titulo_original ?? '');
    base.enPapeleraEn = Date.parse(String(meta.papelera)) || Date.now();
    base.padreId = typeof meta.padre === 'string' ? meta.padre : null;
  } else if (pr.carpeta === '_plantillas') {
    base.titulo = typeof meta.titulo === 'string' ? meta.titulo : pr.nombre;
    base.esPlantilla = 1;
  } else if (pr.carpeta === '_diario') {
    base.titulo = pr.nombre;
    base.fechaDiaria = pr.nombre;
  } else {
    base.titulo = typeof meta.titulo === 'string' ? meta.titulo : pr.nombre;
    base.padreId = pr.carpeta ? idPorRuta.get(`espacios/${pr.esp}/${pr.carpeta}.md`) ?? null : null;
  }
  base.tituloNorm = normalizar(base.titulo);
  return base;
}

/* ---------- sincronizar ---------- */
let enCurso: Promise<Resultado> | null = null;

/** Una sola sincronización a la vez por pestaña, y una por dispositivo con Web Locks si existe. */
export function sincronizar(cfg?: ConfigSync, f?: typeof fetch): Promise<Resultado> {
  if (enCurso) return enCurso;
  const run = async () => {
    const c = cfg ?? (await leerConfig());
    if (!c) throw new ErrorGitHub(0, 'token', 'Configura el repositorio y el token en Ajustes');
    const locks = (globalThis.navigator as Navigator | undefined)?.locks;
    return locks ? locks.request('notas-sync', () => sincronizarYa(c, f)) : sincronizarYa(c, f);
  };
  enCurso = run().finally(() => { enCurso = null; });
  return enCurso;
}

async function sincronizarYa(cfg: ConfigSync, f?: typeof fetch): Promise<Resultado> {
  const gh = new GitHub(cfg.token, cfg.repo, 'main', f);
  await gh.comprobar();
  const res: Resultado = { subidos: 0, bajados: 0, conflictos: [] };

  for (let intento = 0; intento < 4; intento++) {
    let cab = await gh.cabeza();
    if (!cab) { await gh.inicializar(); cab = await gh.cabeza(); }
    if (!cab) throw new ErrorGitHub(0, 'otro', 'No se pudo inicializar el repositorio');

    const remoto = new Map((await gh.arbol(cab.arbol)).filter((e) => GESTIONADO(e.path)).map((e) => [e.path, e.sha]));
    const snapArr = await db.archivos.toArray();
    const snap = new Map(snapArr.map((s) => [s.ruta, s]));

    /* ===== 1. BAJAR ===== */
    const cambiados = [...remoto].filter(([p, sha]) => snap.get(p)?.sha !== sha).map(([p]) => p);
    const textos = new Map<string, string>();
    for (let i = 0; i < cambiados.length; i += 8) {
      const lote = cambiados.slice(i, i + 8);
      const ts = await Promise.all(lote.map((p) => gh.blob(remoto.get(p)!)));
      lote.forEach((p, k) => textos.set(p, ts[k]));
    }
    res.bajados += await aplicarRemoto(remoto, textos, snap, res);

    /* ===== 2. SUBIR ===== */
    const locales = await archivosTodos();
    const shas = await Promise.all(locales.map((a) => shaBlob(a.texto)));
    const cambios: { path: string; texto: string | null }[] = [];
    locales.forEach((a, i) => { if (remoto.get(a.ruta) !== shas[i]) cambios.push({ path: a.ruta, texto: a.texto }); });
    const localSet = new Set(locales.map((a) => a.ruta));
    for (const p of remoto.keys()) if (!localSet.has(p)) cambios.push({ path: p, texto: null });

    const guardarSnap = async (commit: string) => {
      await db.transaction('rw', db.archivos, db.ajustes, async () => {
        await db.archivos.clear();
        await db.archivos.bulkPut(locales.map((a, i): ArchivoSync => ({ ruta: a.ruta, espacioId: a.espacioId, paginaId: a.paginaId, sha: shas[i], base: a.texto })));
        await db.ajustes.put({ clave: 'sync-estado', valor: { ultimoCommit: commit, ultimaSync: Date.now(), error: null } });
      });
    };

    if (!cambios.length) { await guardarSnap(cab.commit); res.commit = cab.commit; return res; }

    const paginasTocadas = cambios.filter((c) => c.path.endsWith('.md')).length;
    const msg = `sync: ${paginasTocadas || cambios.length} archivo${(paginasTocadas || cambios.length) > 1 ? 's' : ''}${cfg.dispositivo ? ` (${cfg.dispositivo})` : ''}`;
    const arbol = await gh.crearArbol(cab.arbol, cambios);
    const commit = await gh.crearCommit(msg, arbol, cab.commit);
    if (await gh.moverRama(commit)) {
      await guardarSnap(commit);
      res.subidos += cambios.length;
      res.commit = commit;
      return res;
    }
    // Alguien subió algo entre medias: se vuelve a bajar y fusionar.
  }
  throw new ErrorGitHub(0, 'conflicto', 'El repositorio cambia demasiado rápido; se reintentará');
}

/** Aplica en local lo que cambió en el repo. Devuelve cuántas páginas se tocaron. */
async function aplicarRemoto(remoto: Map<string, string>, textos: Map<string, string>, snap: Map<string, ArchivoSync>, res: Resultado): Promise<number> {
  let n = 0;
  // ---- espacios (config.json y espacio.json) ----
  const cfgTxt = textos.get('.app/config.json');
  if (cfgTxt) {
    try {
      const c = JSON.parse(cfgTxt) as { espacios?: { id: ID; nombre: string }[] };
      for (const e of c.espacios ?? []) {
        const ya = await db.espacios.get(e.id);
        if (!ya) await db.espacios.add({ id: e.id, nombre: e.nombre, creadoEn: Date.now(), ajustes: { semanaEmpieza: 1 } } as Espacio);
      }
    } catch { /* config ilegible: se regenera al subir */ }
  }
  for (const [p, t] of textos) {
    const m = /^espacios\/([^/]+)\/espacio\.json$/.exec(p);
    if (!m) continue;
    try {
      const j = JSON.parse(t) as { nombre?: string; ajustes?: Espacio['ajustes'] };
      const ya = await db.espacios.get(m[1]);
      if (ya) await db.espacios.update(m[1], { nombre: j.nombre ?? ya.nombre, ajustes: { ...ya.ajustes, ...j.ajustes } });
      else await db.espacios.add({ id: m[1], nombre: j.nombre ?? 'Espacio', creadoEn: Date.now(), ajustes: { semanaEmpieza: 1, ...j.ajustes } });
    } catch { /* */ }
  }
  const pubTxt = textos.get('.app/publicaciones.json');
  if (pubTxt) { try { await db.ajustes.put({ clave: 'publicaciones', valor: publicacionesValidas(JSON.parse(pubTxt)) }); } catch { /* */ } }

  // ---- páginas ----
  const idPorRuta = new Map<string, ID>();
  for (const [p] of remoto) if (p.endsWith('.md')) {
    const t = textos.get(p);
    const id = t ? (leerMd(t).meta.id as string | undefined) : snap.get(p)?.paginaId;
    if (id) idPorRuta.set(p, id);
  }
  // los archivos sin id (creados fuera de la app) reciben uno nuevo
  const md = [...textos.keys()].filter((p) => p.endsWith('.md') && partesRuta(p)).sort((a, b) => a.split('/').length - b.split('/').length);
  for (const p of md) if (!idPorRuta.has(p)) idPorRuta.set(p, ulid());

  const snapPorPagina = new Map([...snap.values()].filter((s) => s.paginaId).map((s) => [s.paginaId!, s]));
  const locales = new Map((await archivosTodos()).filter((a) => a.paginaId).map((a) => [a.paginaId!, a] as [ID, ArchivoLocal]));
  const idsRemotos = new Set(idPorRuta.values());

  for (const ruta of md) {
    const texto = textos.get(ruta)!;
    const id = idPorRuta.get(ruta)!;
    const previa = await db.paginas.get(id);
    const remota = paginaDeArchivo(ruta, leerMd(texto).meta.id ? texto : texto, idPorRuta, previa ?? ({ id } as Pagina));
    remota.id = id;
    if (!(await db.espacios.get(remota.espacioId))) continue; // espacio desconocido: se ignora
    const s = snapPorPagina.get(id);
    const local = locales.get(id);
    const sucia = !!previa && (!s || !local || local.texto !== s.base || local.ruta !== s.ruta);
    if (!previa || !sucia) {
      await ponerPagina({ ...remota, vistaEn: previa?.vistaEn });
      n++;
      continue;
    }
    // ---- cambió en los dos lados: fusión a tres bandas sobre el texto del archivo ----
    const r = merge(local!.texto.split('\n'), (s?.base ?? '').split('\n'), texto.split('\n'));
    if (!r.conflict) {
      const fusion = paginaDeArchivo(ruta, r.result.join('\n'), idPorRuta, previa);
      // título y carpeta: gana el lado que los cambió (si local los cambió, local)
      const localMovio = !!s && local!.ruta !== s.ruta;
      await ponerPagina({ ...fusion, id, ...(localMovio ? { titulo: previa.titulo, tituloNorm: previa.tituloNorm, padreId: previa.padreId, orden: previa.orden, esPlantilla: previa.esPlantilla, fechaDiaria: previa.fechaDiaria, enPapeleraEn: previa.enPapeleraEn } : {}), actualizadoEn: Date.now(), vistaEn: previa.vistaEn });
      n++;
    } else {
      // choque real: se queda la versión local y la remota se guarda como copia de conflicto
      const fecha = new Date().toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const copia: Pagina = { ...remota, id: ulid(), titulo: `${remota.titulo} (conflicto ${fecha})`, tituloNorm: normalizar(`${remota.titulo} (conflicto ${fecha})`), favorita: 0, creadoEn: Date.now(), actualizadoEn: Date.now() };
      await ponerPagina(copia);
      res.conflictos.push(remota.titulo);
      n++;
    }
  }

  // ---- borrados en el repo ----
  for (const [ruta, s] of snap) {
    if (remoto.has(ruta) || !s.paginaId || idsRemotos.has(s.paginaId)) continue; // movidas a otra ruta conservan su id
    const local = locales.get(s.paginaId);
    if (local && local.texto === s.base) {
      await db.enlaces.where('origenId').equals(s.paginaId).delete();
      await db.etiquetas.where('paginaId').equals(s.paginaId).delete();
      await db.paginas.delete(s.paginaId);
      n++;
    }
    // si se editó en local, se conserva y volverá a subirse
  }
  // ---- espacios borrados en el repo (sin cambios locales) ----
  for (const [ruta, s] of snap) {
    const m = /^espacios\/([^/]+)\/espacio\.json$/.exec(ruta);
    if (!m || remoto.has(ruta)) continue;
    const quedan = await db.paginas.where('espacioId').equals(m[1]).count();
    if (!quedan && s) await db.espacios.delete(m[1]);
  }
  return n;
}
