// Cliente mínimo de la API REST pública de GitHub (Git Data API + Contents API).
// Solo usa el token del usuario; nunca sale del dispositivo salvo hacia api.github.com.

export type CodigoError = 'token' | 'permiso' | 'repo' | 'limite' | 'conflicto' | 'red' | 'otro';
export class ErrorGitHub extends Error {
  status: number;
  codigo: CodigoError;
  constructor(status: number, codigo: CodigoError, mensaje: string) {
    super(mensaje);
    this.status = status;
    this.codigo = codigo;
  }
}

/** Ruta de la Contents API: se rechazan segmentos vacíos, «.» y «..», porque fetch los normaliza
 *  y la petición podría salir del repositorio configurado. */
export function rutaSegura(path: string): string {
  const seg = path.split('/');
  if (seg.some((s) => s === '' || s === '.' || s === '..')) throw new ErrorGitHub(0, 'otro', 'Ruta de archivo no válida');
  return seg.map(encodeURIComponent).join('/');
}

export interface Cabeza { commit: string; arbol: string }
export interface Entrada { path: string; sha: string }

const API = 'https://api.github.com';

export const utf8 = new TextEncoder();
const dec = new TextDecoder();

export function aBase64(texto: string): string {
  const bytes = utf8.encode(texto);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function deBase64(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return dec.decode(bytes);
}

/** sha de blob de git: sha1("blob <bytes>\0<contenido>"). Permite saber si un archivo cambió sin descargarlo. */
export async function shaBlob(texto: string): Promise<string> {
  const cuerpo = utf8.encode(texto);
  const cab = utf8.encode(`blob ${cuerpo.length}\0`);
  const todo = new Uint8Array(cab.length + cuerpo.length);
  todo.set(cab); todo.set(cuerpo, cab.length);
  const h = await crypto.subtle.digest('SHA-1', todo);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class GitHub {
  private token: string;
  repo: string;
  rama: string;
  private f: typeof fetch;
  constructor(token: string, repo: string, rama = 'main', f: typeof fetch = (...a) => fetch(...a)) {
    this.token = token; this.repo = repo; this.rama = rama; this.f = f;
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new ErrorGitHub(0, 'repo', 'El repositorio debe tener el formato usuario/nombre');
  }

  private async pedir<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
    let r: Response;
    try {
      r = await this.f(`${API}/repos/${this.repo}${ruta}`, {
        method: metodo,
        headers: {
          Authorization: `Bearer ${this.token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(cuerpo ? { 'Content-Type': 'application/json' } : {}),
        },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        cache: 'no-store',
      });
    } catch {
      throw new ErrorGitHub(0, 'red', 'Sin conexión con GitHub');
    }
    if (r.ok) return (r.status === 204 ? undefined : await r.json()) as T;
    const msg = await r.json().then((j: { message?: string }) => j.message ?? '').catch(() => '');
    if (r.status === 401) throw new ErrorGitHub(401, 'token', 'El token no es válido o ha caducado');
    if (r.status === 403 && /rate limit/i.test(msg)) throw new ErrorGitHub(403, 'limite', 'Límite de peticiones de GitHub alcanzado; se reintentará más tarde');
    if (r.status === 403) throw new ErrorGitHub(403, 'permiso', 'El token no tiene permiso de escritura en este repositorio');
    if (r.status === 404) throw new ErrorGitHub(404, 'repo', 'No se encuentra el repositorio (o el token no tiene acceso a él)');
    if (r.status === 409) throw new ErrorGitHub(409, 'conflicto', msg || 'Repositorio vacío');
    if (r.status === 422) throw new ErrorGitHub(422, 'conflicto', msg || 'Cambio rechazado');
    throw new ErrorGitHub(r.status, 'otro', msg || `Error ${r.status} de GitHub`);
  }

  /** Comprueba acceso y permiso de escritura. */
  async comprobar(): Promise<{ privado: boolean; escritura: boolean; rama: string }> {
    const r = await this.pedir<{ private: boolean; permissions?: { push?: boolean }; default_branch?: string }>('GET', '');
    if (r.default_branch) this.rama = r.default_branch;
    return { privado: r.private, escritura: !!r.permissions?.push, rama: this.rama };
  }

  /** Último commit de la rama, o null si el repo está vacío. */
  async cabeza(): Promise<Cabeza | null> {
    try {
      const ref = await this.pedir<{ object: { sha: string } }>('GET', `/git/ref/heads/${this.rama}`);
      const c = await this.pedir<{ tree: { sha: string } }>('GET', `/git/commits/${ref.object.sha}`);
      return { commit: ref.object.sha, arbol: c.tree.sha };
    } catch (e) {
      if (e instanceof ErrorGitHub && (e.status === 409 || e.status === 404)) {
        // 409 = repo vacío; 404 aquí = la rama no existe (el repo sí, porque comprobar() pasó)
        if (e.status === 404) await this.pedir('GET', ''); // si el repo no existe, esto lanza el 404 correcto
        return null;
      }
      throw e;
    }
  }

  /** Crea el primer commit en un repo vacío (la Git Data API no funciona sobre repos vacíos). */
  async inicializar() {
    await this.pedir('PUT', '/contents/README.md', {
      message: 'Inicia el repositorio de notas',
      content: aBase64('# Telar\n\nRepositorio de datos de Telar. Cada página es un archivo Markdown dentro de `espacios/`.\n'),
      branch: this.rama,
    });
  }

  async arbol(sha: string): Promise<Entrada[]> {
    const r = await this.pedir<{ tree: { path: string; type: string; sha: string }[]; truncated: boolean }>('GET', `/git/trees/${sha}?recursive=1`);
    if (r.truncated) throw new ErrorGitHub(0, 'otro', 'El repositorio es demasiado grande para leerlo de una vez');
    return r.tree.filter((t) => t.type === 'blob').map((t) => ({ path: t.path, sha: t.sha }));
  }

  async blob(sha: string): Promise<string> {
    const r = await this.pedir<{ content: string; encoding: string }>('GET', `/git/blobs/${sha}`);
    return r.encoding === 'base64' ? deBase64(r.content) : r.content;
  }

  /** Árbol nuevo sobre `base`: texto para altas/cambios, null para borrar. */
  async crearArbol(base: string, cambios: { path: string; texto: string | null }[]): Promise<string> {
    const r = await this.pedir<{ sha: string }>('POST', '/git/trees', {
      base_tree: base,
      tree: cambios.map((c) => (c.texto === null ? { path: c.path, mode: '100644', type: 'blob', sha: null } : { path: c.path, mode: '100644', type: 'blob', content: c.texto })),
    });
    return r.sha;
  }

  async crearCommit(mensaje: string, arbol: string, padre: string): Promise<string> {
    const r = await this.pedir<{ sha: string }>('POST', '/git/commits', { message: mensaje, tree: arbol, parents: [padre] });
    return r.sha;
  }

  /** Avanza la rama solo si nadie ha subido nada entre medias (sin force). Devuelve false si hay que reintentar. */
  async moverRama(commit: string): Promise<boolean> {
    try {
      await this.pedir('PATCH', `/git/refs/heads/${this.rama}`, { sha: commit, force: false });
      return true;
    } catch (e) {
      if (e instanceof ErrorGitHub && e.status === 422) return false;
      throw e;
    }
  }

  /* --- Contents API (para publicar archivos sueltos en el repo público) --- */
  async shaDe(path: string): Promise<string | null> {
    try {
      const r = await this.pedir<{ sha: string }>('GET', `/contents/${rutaSegura(path)}?ref=${this.rama}`);
      return r.sha;
    } catch (e) {
      if (e instanceof ErrorGitHub && e.status === 404) return null;
      throw e;
    }
  }

  async ponerArchivo(path: string, texto: string, mensaje: string) {
    const sha = await this.shaDe(path);
    if (sha && sha === (await shaBlob(texto))) return; // sin cambios
    await this.pedir('PUT', `/contents/${rutaSegura(path)}`, { message: mensaje, content: aBase64(texto), branch: this.rama, ...(sha ? { sha } : {}) });
  }

  async borrarArchivo(path: string, mensaje: string) {
    const sha = await this.shaDe(path);
    if (!sha) return;
    await this.pedir('DELETE', `/contents/${rutaSegura(path)}`, { message: mensaje, sha, branch: this.rama });
  }
}
