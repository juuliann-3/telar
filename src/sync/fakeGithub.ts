// GitHub falso en memoria, solo para tests: implementa las rutas que usa el cliente.
import { aBase64, deBase64, shaBlob } from './github';

export function crearGitHubFalso(opts: { vacio?: boolean; publico?: boolean } = {}) {
  const blobs = new Map<string, string>();
  const arboles = new Map<string, Map<string, string>>();
  const commits = new Map<string, { arbol: string; padre: string | null; mensaje: string }>();
  let cabeza: string | null = null;
  let n = 0;
  const id = (p: string) => `${p}${(++n).toString(16).padStart(8, '0')}`;
  /** Para simular que otro dispositivo sube algo justo entre crear el commit y mover la rama. */
  const estado = { antesDeMover: null as null | (() => Promise<void>), peticiones: 0 };

  const ponerCommit = async (cambios: Map<string, string | null>, mensaje: string) => {
    const base = cabeza ? new Map(arboles.get(commits.get(cabeza)!.arbol)!) : new Map<string, string>();
    for (const [p, t] of cambios) {
      if (t === null) base.delete(p);
      else { const s = await shaBlob(t); blobs.set(s, t); base.set(p, s); }
    }
    const a = id('t'); arboles.set(a, base);
    const c = id('c'); commits.set(c, { arbol: a, padre: cabeza, mensaje });
    cabeza = c;
  };

  if (!opts.vacio) void ponerCommit(new Map([['README.md', '# hola\n']]), 'inicial');

  const json = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  const fetchFalso: typeof fetch = async (input, init) => {
    estado.peticiones++;
    const url = new URL(String(input));
    const m = /^\/repos\/[^/]+\/[^/]+(.*)$/.exec(url.pathname)!;
    const ruta = m[1];
    const metodo = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (!String(new Headers(init?.headers).get('authorization')).includes('token-bueno')) return json(401, { message: 'Bad credentials' });

    if (metodo === 'GET' && ruta === '') return json(200, { private: !opts.publico, permissions: { push: true }, default_branch: 'main' });
    if (metodo === 'GET' && ruta === '/git/ref/heads/main') return cabeza ? json(200, { object: { sha: cabeza } }) : json(409, { message: 'Git Repository is empty.' });
    let r: RegExpExecArray | null;
    if (metodo === 'GET' && (r = /^\/git\/commits\/(\w+)$/.exec(ruta))) return json(200, { tree: { sha: commits.get(r[1])!.arbol } });
    if (metodo === 'GET' && (r = /^\/git\/trees\/(\w+)$/.exec(ruta))) {
      const a = arboles.get(r[1])!;
      return json(200, { truncated: false, tree: [...a].map(([path, sha]) => ({ path, type: 'blob', sha })) });
    }
    if (metodo === 'GET' && (r = /^\/git\/blobs\/(\w+)$/.exec(ruta))) return json(200, { encoding: 'base64', content: aBase64(blobs.get(r[1])!) });
    if (metodo === 'POST' && ruta === '/git/trees') {
      const base = new Map(arboles.get(body.base_tree)!);
      for (const e of body.tree) {
        if (e.sha === null) base.delete(e.path);
        else { const s = await shaBlob(e.content); blobs.set(s, e.content); base.set(e.path, s); }
      }
      const a = id('t'); arboles.set(a, base);
      return json(201, { sha: a });
    }
    if (metodo === 'POST' && ruta === '/git/commits') {
      const c = id('c'); commits.set(c, { arbol: body.tree, padre: body.parents[0], mensaje: body.message });
      return json(201, { sha: c });
    }
    if (metodo === 'PATCH' && ruta === '/git/refs/heads/main') {
      if (estado.antesDeMover) { const f = estado.antesDeMover; estado.antesDeMover = null; await f(); }
      if (commits.get(body.sha)!.padre !== cabeza) return json(422, { message: 'Update is not a fast forward' });
      cabeza = body.sha;
      return json(200, { object: { sha: cabeza } });
    }
    if (metodo === 'PUT' && (r = /^\/contents\/(.+)$/.exec(ruta))) {
      await ponerCommit(new Map([[decodeURIComponent(r[1]), deBase64(body.content)]]), body.message);
      return json(201, {});
    }
    if (metodo === 'GET' && (r = /^\/contents\/(.+)$/.exec(ruta))) {
      const p = decodeURIComponent(r[1]);
      const s = cabeza ? arboles.get(commits.get(cabeza)!.arbol)!.get(p) : undefined;
      return s ? json(200, { sha: s }) : json(404, { message: 'Not Found' });
    }
    if (metodo === 'DELETE' && (r = /^\/contents\/(.+)$/.exec(ruta))) {
      await ponerCommit(new Map([[decodeURIComponent(r[1]), null]]), body.message);
      return json(200, {});
    }
    return json(404, { message: `Ruta falsa no implementada: ${metodo} ${ruta}` });
  };

  /** Acceso directo al repo, como si alguien editara desde la web de GitHub u otro editor. */
  const archivos = () => (cabeza ? new Map([...arboles.get(commits.get(cabeza)!.arbol)!].map(([p, s]) => [p, blobs.get(s)!])) : new Map<string, string>());
  const editarExterno = (cambios: Record<string, string | null>, mensaje = 'edición externa') => ponerCommit(new Map(Object.entries(cambios)), mensaje);
  const historial = () => { const out: string[] = []; let c = cabeza; while (c) { out.push(commits.get(c)!.mensaje); c = commits.get(c)!.padre; } return out; };

  return { fetch: fetchFalso, archivos, editarExterno, historial, estado };
}
