import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { crearGitHubFalso } from './fakeGithub';

type Disp = Awaited<ReturnType<typeof dispositivo>>;
let k = 0;
/** Cada "dispositivo" es un grafo de módulos nuevo con su propia base de datos. */
async function dispositivo(gh: ReturnType<typeof crearGitHubFalso>, nombre = `d${++k}`) {
  vi.resetModules();
  (globalThis as { __NOTAS_DB__?: string }).__NOTAS_DB__ = `${nombre}-${Math.random()}`;
  const repo = await import('../data/repo');
  const motor = await import('./motor');
  const { db } = await import('../data/db');
  const cfg = { repo: 'julian/notas-datos', token: 'token-bueno', dispositivo: nombre };
  const sync = () => motor.sincronizar(cfg, gh.fetch);
  const pag = async (titulo: string) => (await db.paginas.toArray()).find((p) => p.titulo === titulo);
  return { repo, motor, db, sync, pag };
}

const espacioCon = async (d: Disp) => {
  const e = await d.repo.crearEspacio('Mis notas', false);
  return e.id;
};

describe('sincronización con GitHub', () => {
  it('sube un espacio nuevo y otro dispositivo lo baja entero', async () => {
    const gh = crearGitHubFalso();
    const a = await dispositivo(gh, 'portatil');
    const esp = await espacioCon(a);
    const proy = await a.repo.crearPagina({ espacioId: esp, titulo: 'Proyecto', icono: '🚀' });
    await a.repo.crearPagina({ espacioId: esp, titulo: 'Ideas', padreId: proy.id, cuerpo: 'Ver [[Proyecto]] #web' });
    const r = await a.sync();
    expect(r.subidos).toBeGreaterThan(0);
    const files = [...gh.archivos().keys()].sort();
    expect(files).toContain(`espacios/${esp}/Proyecto.md`);
    expect(files).toContain(`espacios/${esp}/Proyecto/Ideas.md`);
    expect(files).toContain('.app/config.json');
    expect(gh.historial()[0]).toMatch(/^sync: \d+ archivos? \(portatil\)$/);

    const b = await dispositivo(gh, 'movil');
    await b.sync();
    expect((await b.db.espacios.get(esp))?.nombre).toBe('Mis notas');
    const ideas = await b.pag('Ideas');
    expect(ideas?.padreId).toBe(proy.id);
    expect(ideas?.cuerpo).toBe('Ver [[Proyecto]] #web');
    expect((await b.pag('Proyecto'))?.icono).toBe('🚀');
    expect((await b.db.etiquetas.toArray()).map((t) => t.etiqueta)).toEqual(['web']);
    // segunda sync sin cambios: no crea commits
    const antes = gh.historial().length;
    await b.sync(); await a.sync();
    expect(gh.historial().length).toBe(antes);
  });

  it('repo vacío: lo inicializa', async () => {
    const gh = crearGitHubFalso({ vacio: true });
    const a = await dispositivo(gh);
    await espacioCon(a);
    await a.sync();
    expect([...gh.archivos().keys()]).toContain('README.md');
    expect([...gh.archivos().keys()]).toContain('.app/config.json');
  });

  it('ediciones en líneas distintas en dos dispositivos se fusionan', async () => {
    const gh = crearGitHubFalso();
    const a = await dispositivo(gh);
    const esp = await espacioCon(a);
    const p = await a.repo.crearPagina({ espacioId: esp, titulo: 'Lista', cuerpo: 'uno\n\ndos\n\ntres' });
    await a.sync();
    const b = await dispositivo(gh);
    await b.sync();
    await a.repo.guardarCuerpo(p.id, 'UNO\n\ndos\n\ntres');
    await b.repo.guardarCuerpo(p.id, 'uno\n\ndos\n\nTRES');
    await a.sync();
    const r = await b.sync();
    expect(r.conflictos).toEqual([]);
    expect((await b.db.paginas.get(p.id))?.cuerpo).toBe('UNO\n\ndos\n\nTRES');
    await a.sync();
    expect((await a.db.paginas.get(p.id))?.cuerpo).toBe('UNO\n\ndos\n\nTRES');
  });

  it('choque real: se queda la local y la otra se guarda como copia de conflicto', async () => {
    const gh = crearGitHubFalso();
    const a = await dispositivo(gh);
    const esp = await espacioCon(a);
    const p = await a.repo.crearPagina({ espacioId: esp, titulo: 'Nota', cuerpo: 'original' });
    await a.sync();
    const b = await dispositivo(gh);
    await b.sync();
    await a.repo.guardarCuerpo(p.id, 'versión A');
    await b.repo.guardarCuerpo(p.id, 'versión B');
    await a.sync();
    const r = await b.sync();
    expect(r.conflictos).toEqual(['Nota']);
    expect((await b.db.paginas.get(p.id))?.cuerpo).toBe('versión B');
    const copia = (await b.db.paginas.toArray()).find((x) => x.titulo.startsWith('Nota (conflicto'));
    expect(copia?.cuerpo).toBe('versión A');
    await a.sync();
    expect((await a.db.paginas.get(p.id))?.cuerpo).toBe('versión B'); // ambos convergen
    expect((await a.db.paginas.toArray()).some((x) => x.titulo.startsWith('Nota (conflicto'))).toBe(true);
  });

  it('renombrar en un dispositivo mueve el archivo y actualiza enlaces en el otro', async () => {
    const gh = crearGitHubFalso();
    const a = await dispositivo(gh);
    const esp = await espacioCon(a);
    const p = await a.repo.crearPagina({ espacioId: esp, titulo: 'Viejo' });
    await a.repo.crearPagina({ espacioId: esp, titulo: 'Hija', padreId: p.id });
    const o = await a.repo.crearPagina({ espacioId: esp, titulo: 'Otra', cuerpo: '[[Viejo]]' });
    await a.sync();
    const b = await dispositivo(gh);
    await b.sync();
    await a.repo.renombrarPagina(p.id, 'Nuevo');
    await a.sync();
    const files = [...gh.archivos().keys()];
    expect(files).toContain(`espacios/${esp}/Nuevo.md`);
    expect(files).toContain(`espacios/${esp}/Nuevo/Hija.md`);
    expect(files).not.toContain(`espacios/${esp}/Viejo.md`);
    await b.sync();
    expect((await b.db.paginas.get(p.id))?.titulo).toBe('Nuevo');
    expect((await b.db.paginas.get(o.id))?.cuerpo).toBe('[[Nuevo]]');
    expect((await b.pag('Hija'))?.padreId).toBe(p.id);
    expect(await b.db.paginas.count()).toBe(3);
  });

  it('borrar en uno lo borra en el otro (si allí no se editó)', async () => {
    const gh = crearGitHubFalso();
    const a = await dispositivo(gh);
    const esp = await espacioCon(a);
    const p = await a.repo.crearPagina({ espacioId: esp, titulo: 'Efímera' });
    await a.sync();
    const b = await dispositivo(gh);
    await b.sync();
    await a.repo.borrarDefinitivo(p.id);
    await a.sync();
    await b.sync();
    expect(await b.db.paginas.get(p.id)).toBeUndefined();
  });

  it('papelera viaja con su fecha y se restaura en el otro', async () => {
    const gh = crearGitHubFalso();
    const a = await dispositivo(gh);
    const esp = await espacioCon(a);
    const p = await a.repo.crearPagina({ espacioId: esp, titulo: 'Tirar' });
    await a.repo.aPapelera(p.id);
    await a.sync();
    expect([...gh.archivos().keys()]).toContain(`espacios/${esp}/_papelera/${p.id}.md`);
    const b = await dispositivo(gh);
    await b.sync();
    expect((await b.db.paginas.get(p.id))?.enPapeleraEn).toBeGreaterThan(0);
    await b.repo.restaurar(p.id);
    await b.sync();
    expect([...gh.archivos().keys()]).toContain(`espacios/${esp}/Tirar.md`);
  });

  it('archivo creado fuera de la app (web de GitHub u otro editor) se importa y recibe id', async () => {
    const gh = crearGitHubFalso();
    const a = await dispositivo(gh);
    const esp = await espacioCon(a);
    await a.sync();
    await gh.editarExterno({ [`espacios/${esp}/Desde fuera.md`]: '---\ntags: [externo]\n---\n\nHola [[Otra]]\n' });
    await a.sync();
    const p = await a.pag('Desde fuera');
    expect(p?.cuerpo).toBe('Hola [[Otra]]');
    expect(p?.propiedades).toEqual({ tags: ['externo'] });
    expect(gh.archivos().get(`espacios/${esp}/Desde fuera.md`)).toContain(`id: ${p!.id}`);
  });

  it('si otro sube justo entre medias, se vuelve a bajar y reintenta sin perder nada', async () => {
    const gh = crearGitHubFalso();
    const a = await dispositivo(gh);
    const esp = await espacioCon(a);
    await a.sync();
    await a.repo.crearPagina({ espacioId: esp, titulo: 'Mía' });
    gh.estado.antesDeMover = () => gh.editarExterno({ [`espacios/${esp}/Ajena.md`]: 'de otro sitio\n' });
    await a.sync();
    const files = [...gh.archivos().keys()];
    expect(files).toContain(`espacios/${esp}/Mía.md`);
    expect(files).toContain(`espacios/${esp}/Ajena.md`);
    expect(await a.pag('Ajena')).toBeTruthy();
  });

  it('título con caracteres prohibidos en nombre de archivo se conserva', async () => {
    const gh = crearGitHubFalso();
    const a = await dispositivo(gh);
    const esp = await espacioCon(a);
    await a.repo.crearPagina({ espacioId: esp, titulo: '¿Qué/cuándo?' });
    await a.sync();
    const b = await dispositivo(gh);
    await b.sync();
    expect(await b.pag('¿Qué/cuándo?')).toBeTruthy();
  });

  it('token malo: error claro', async () => {
    const gh = crearGitHubFalso();
    const a = await dispositivo(gh);
    await expect(a.motor.sincronizar({ repo: 'julian/notas-datos', token: 'malo' }, gh.fetch)).rejects.toThrow('El token no es válido');
  });
});

describe('publicar con GitHub falso', () => {
  it('publica con subpáginas, actualiza índice y despublica', async () => {
    const datos = crearGitHubFalso();
    const pub = crearGitHubFalso({ publico: true });
    const a = await dispositivo(datos);
    const esp = await espacioCon(a);
    const madre = await a.repo.crearPagina({ espacioId: esp, titulo: 'Web', cuerpo: 'Ver [[Hija]] y [[Secreta]]' });
    await a.repo.crearPagina({ espacioId: esp, titulo: 'Hija', padreId: madre.id, cuerpo: 'hola' });
    await a.repo.crearPagina({ espacioId: esp, titulo: 'Secreta', cuerpo: 'no' });
    await a.db.ajustes.bulkPut([{ clave: 'github', valor: { repo: 'julian/notas-datos', publico: 'julian/notas-publicadas' } }, { clave: 'github-token', valor: 'token-bueno' }]);
    const orig = globalThis.fetch;
    globalThis.fetch = pub.fetch;
    try {
      const { publicar, despublicar, leerPublicaciones } = await import('./publicar');
      const url = await publicar(madre.id, true);
      expect(url).toMatch(/^https:\/\/julian\.github\.io\/notas-publicadas\/p\/web-\w{6}\/$/);
      const files = pub.archivos();
      const html = [...files].find(([p]) => p.startsWith('p/web-'))![1];
      expect(html).toMatch(/<a href="\.\.\/hija-\w{6}\/">Hija<\/a>/);
      expect(html).not.toMatch(/Secreta<\/a>/);
      expect([...files.keys()].filter((p) => p.startsWith('p/')).length).toBe(2);
      expect(files.get('index.html')).toContain('Web');
      expect((await leerPublicaciones()).length).toBe(2);
      await despublicar(madre.id);
      expect([...pub.archivos().keys()].filter((p) => p.startsWith('p/')).length).toBe(0);
      expect(await leerPublicaciones()).toEqual([]);
    } finally { globalThis.fetch = orig; }
    // las publicaciones viajan en la sync
    await a.sync();
    expect(datos.archivos().get('.app/publicaciones.json')).toBe('[]\n');
  });
});

describe('publicaciones que llegan del repo de datos (auditoría)', () => {
  const XSS = 'a/"><script>alert(1)</script><a href="';
  const TRAVESIA = '../../../otro-repo/contents/docs';

  it('descarta slugs con HTML o «..» al sincronizar y el índice publicado sale limpio', async () => {
    const datos = crearGitHubFalso();
    const pub = crearGitHubFalso({ publico: true });
    const a = await dispositivo(datos);
    const esp = await espacioCon(a);
    const p = await a.repo.crearPagina({ espacioId: esp, titulo: 'Mía', cuerpo: 'hola' });
    await a.sync();
    const buena = { paginaId: 'OTRA', slug: 'otra-abc123', titulo: 'Otra', subpaginas: false, publicadaEn: 1 };
    await datos.editarExterno({ '.app/publicaciones.json': JSON.stringify([
      buena,
      { paginaId: 'X', slug: XSS, titulo: 'Inocente', subpaginas: false, publicadaEn: 2 },
      { paginaId: 'Y', slug: TRAVESIA, titulo: 'x', subpaginas: false, publicadaEn: 3, por: p.id },
      { paginaId: 'Z', slug: 'sin-tipos' },
    ]) });
    await a.sync();
    const { publicar, despublicar, leerPublicaciones } = await import('./publicar');
    expect(await leerPublicaciones()).toEqual([buena]);

    await a.db.ajustes.bulkPut([{ clave: 'github', valor: { repo: 'julian/notas-datos', publico: 'julian/notas-publicadas' } }, { clave: 'github-token', valor: 'token-bueno' }]);
    const orig = globalThis.fetch;
    const urls: string[] = [];
    globalThis.fetch = ((u: RequestInfo | URL, i?: RequestInit) => { urls.push(new Request(u).url); return pub.fetch(u, i); }) as typeof fetch;
    try {
      await publicar(p.id, false);
      const indice = pub.archivos().get('index.html')!;
      expect(indice).not.toMatch(/<script/i);
      expect(indice).toContain('href="p/otra-abc123/"');
      expect(indice).toContain('Content-Security-Policy');
      await despublicar(p.id);
      expect(urls.every((u) => u.startsWith('https://api.github.com/repos/julian/notas-publicadas'))).toBe(true);
    } finally { globalThis.fetch = orig; }
  });

  it('también filtra lo que ya estaba guardado antes del arreglo', async () => {
    const a = await dispositivo(crearGitHubFalso());
    await a.db.ajustes.put({ clave: 'publicaciones', valor: [{ paginaId: 'X', slug: TRAVESIA, titulo: 'x', subpaginas: false, publicadaEn: 1 }] });
    const { leerPublicaciones } = await import('./publicar');
    expect(await leerPublicaciones()).toEqual([]);
    await a.db.ajustes.put({ clave: 'publicaciones', valor: { no: 'es un array' } });
    expect(await leerPublicaciones()).toEqual([]);
  });

  it('la Contents API rechaza rutas con «..», «.» o segmentos vacíos', async () => {
    const { rutaSegura } = await import('./github');
    expect(rutaSegura('p/mi-pagina/index.html')).toBe('p/mi-pagina/index.html');
    expect(rutaSegura('p/año nuevo/index.html')).toBe('p/a%C3%B1o%20nuevo/index.html');
    for (const r of [`p/${TRAVESIA}/index.html`, 'p/./x', 'p//x', '/x', '..']) expect(() => rutaSegura(r)).toThrow('Ruta de archivo no válida');
  });
});

describe('bases y sync', () => {
  it('una base con registros viaja entera entre dispositivos', async () => {
    const gh = crearGitHubFalso();
    const a = await dispositivo(gh);
    const esp = await espacioCon(a);
    const bases = await import('../data/bases');
    const base = await bases.crearBase(esp, null, 'Tareas');
    await bases.crearRegistro(base.id, { [bases.TITULO]: 'Uno', estado: 'En curso', fecha: '2026-12-01' });
    await a.sync();
    const b = await dispositivo(gh);
    await b.sync();
    const bb = await b.db.paginas.get(base.id);
    expect(bb?.base?.propiedades.map((p) => p.clave)).toEqual(['estado', 'fecha']);
    const uno = await b.pag('Uno');
    expect(uno?.padreId).toBe(base.id);
    expect(uno?.propiedades).toEqual({ estado: 'En curso', fecha: '2026-12-01' });
  });
});

describe('los huecos viajan entre dispositivos', () => {
  it('portada, relación (con su base destino) y base-consulta llegan intactas', async () => {
    const gh = crearGitHubFalso();
    const a = await dispositivo(gh, 'portatil');
    const esp = await espacioCon(a);
    const bases = await import('../data/bases');
    const proy = await bases.crearBase(esp, null, 'Proyectos');
    await bases.crearRegistro(proy.id, { [bases.TITULO]: 'Web' });
    const tareas = await bases.crearBase(esp, null, 'Tareas');
    const k = await bases.anadirPropiedad(tareas.id, 'Proyecto', 'relacion', { baseDestino: proy.id });
    await bases.crearRegistro(tareas.id, { [bases.TITULO]: 'Diseñar', [k]: ['[[Web]]'] });
    const consulta = await bases.crearBase(esp, null, 'Todo #web');
    await bases.ponerOrigen(consulta.id, { tipo: 'consulta', etiqueta: 'web', dentroDe: proy.id });
    await a.repo.actualizarPagina(proy.id, { portada: 'degradado-2' });
    await a.sync();

    const b = await dispositivo(gh, 'movil');
    await b.sync();
    expect((await b.pag('Proyectos'))?.portada).toBe('degradado-2');
    const t = await b.pag('Tareas');
    expect(t?.base?.propiedades.find((p) => p.clave === k)).toMatchObject({ tipo: 'relacion', baseDestino: proy.id });
    expect((await b.pag('Diseñar'))?.propiedades[k]).toEqual(['[[Web]]']);
    expect((await b.pag('Todo #web'))?.base?.origen).toEqual({ tipo: 'consulta', etiqueta: 'web', dentroDe: proy.id });
    // y la relación cuenta como enlace también allí (backlinks)
    const web = await b.pag('Web');
    expect((await b.repo.backlinks(web!)).map((x) => x.pagina.titulo)).toContain('Diseñar');
  });
});
