// S24 + F6: asistente para conectar GitHub (repo privado + token propio), probar, sincronizar y olvidar.
// Claude/la app nunca crea cuentas ni tokens: solo abre las páginas de GitHub ya rellenadas para que el usuario lo haga.
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, CheckCircle2, CloudOff, ExternalLink, GitBranch, Loader2, RefreshCw } from 'lucide-react';
import { db } from '../data/db';
import { Button, Input } from '../ui/base';
import { useToast } from '../ui/overlays';
import { ErrorGitHub, GitHub } from '../sync/github';
import { sincronizarAhora, useSync } from '../sync/auto';
import { cn } from '../ui/cn';

interface Cfg { repo?: string; publico?: string; dispositivo?: string }

const REPO_OK = /^[\w.-]+\/[\w.-]+$/;
export const urlNuevoRepo = (repo?: string, publico = false) => {
  const nombre = repo?.split('/')[1] || (publico ? 'telar-publicadas' : 'telar-datos');
  const q = new URLSearchParams({ name: nombre, visibility: publico ? 'public' : 'private', description: publico ? 'Páginas publicadas desde Telar' : 'Notas de Telar (Markdown)' });
  return `https://github.com/new?${q}`;
};
export const urlNuevoToken = (repo?: string) => {
  const q = new URLSearchParams({ name: 'Telar', description: `Sincronización de Telar${repo ? ' con ' + repo : ''}`, expires_in: '365', contents: 'write' });
  const dueno = repo?.split('/')[0];
  if (dueno) q.set('target_name', dueno);
  return `https://github.com/settings/personal-access-tokens/new?${q}`;
};

/** Traduce los errores de GitHub a qué hacer, en una frase. */
export function explicarError(e: unknown, repo?: string): string {
  if (e instanceof ErrorGitHub) {
    switch (e.codigo) {
      case 'token': return 'GitHub no acepta el token: puede estar mal copiado o haber caducado. Crea otro en el paso 2 y pégalo.';
      case 'repo': return e.status === 404
        ? `No encuentro «${repo}». Comprueba que el nombre es exacto y que, al crear el token, marcaste ese repositorio en «Only select repositories».`
        : e.message;
      case 'permiso': return 'El token puede ver el repositorio pero no escribir. Edítalo en GitHub y pon «Contents» en «Read and write».';
      case 'red': return 'Sin conexión con GitHub. Tus notas siguen a salvo aquí; prueba cuando tengas red.';
      case 'limite': return e.message;
    }
  }
  return e instanceof Error ? e.message : 'No se pudo conectar';
}

function Paso({ n, titulo, hecho, children }: { n: number; titulo: string; hecho?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className={cn('mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold', hecho ? 'bg-accent text-on-accent' : 'bg-accent-soft text-text')}>{hecho ? '✓' : n}</span>
      <div className="min-w-0 flex-1 pb-5">
        <h3 className="mb-1 text-sm font-medium">{titulo}{hecho && <span className="sr-only"> (hecho)</span>}</h3>
        {children}
      </div>
    </li>
  );
}

function hace(ms: number) {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return 'hace un momento';
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return new Date(ms).toLocaleString('es-ES');
}

export function GitHubAjustes() {
  const cfg = (useLiveQuery(() => db.ajustes.get('github'), [])?.valor ?? {}) as Cfg;
  const tieneToken = useLiveQuery(() => db.ajustes.get('github-token').then((t) => !!t?.valor), []);
  const { estado, ultima, error, conflictos } = useSync();
  const [token, setToken] = useState('');
  const [repoTxt, setRepoTxt] = useState<string | null>(null);
  const [prueba, setPrueba] = useState<{ ok: boolean; texto: string } | null>(null);
  const [probando, setProbando] = useState(false);
  const toast = useToast();
  const repo = (repoTxt ?? cfg.repo ?? '').trim();
  const repoValido = REPO_OK.test(repo);
  // leer y escribir en la misma transacción: si se guardan varios campos seguidos, no se pisan
  const guardar = (k: keyof Cfg, v: string) => db.transaction('rw', db.ajustes, async () => {
    const actual = ((await db.ajustes.get('github'))?.valor ?? {}) as Cfg;
    await db.ajustes.put({ clave: 'github', valor: { ...actual, [k]: v.trim() } });
  });

  const conectar = async () => {
    setProbando(true); setPrueba(null);
    const t = token.trim() || ((await db.ajustes.get('github-token'))?.valor as string | undefined) || '';
    if (repoTxt !== null) await guardar('repo', repoTxt);
    const cfgAct = ((await db.ajustes.get('github'))?.valor ?? {}) as Cfg;
    try {
      if (!cfgAct.repo) throw new Error('Escribe el repositorio de datos (paso 1), con el formato usuario/nombre.');
      if (!REPO_OK.test(cfgAct.repo)) throw new Error('El repositorio debe tener el formato usuario/nombre, por ejemplo julian/telar-datos.');
      if (!t) throw new Error('Pega el token que creaste en el paso 2.');
      const info = await new GitHub(t, cfgAct.repo).comprobar();
      if (!info.escritura) throw new ErrorGitHub(403, 'permiso', '');
      const avisos: string[] = [];
      if (!info.privado) avisos.push('Ojo: el repositorio es PÚBLICO y cualquiera puede leer tus notas. Hazlo privado en GitHub (Settings → General → Danger Zone).');
      if (cfgAct.publico) {
        const p = await new GitHub(t, cfgAct.publico).comprobar().catch(() => null);
        if (!p) avisos.push(`El token no llega a ${cfgAct.publico}: publicar no funcionará hasta que lo añadas al token.`);
        else if (p.privado) avisos.push(`${cfgAct.publico} es privado: GitHub Pages gratis necesita que sea público.`);
      }
      setPrueba({ ok: true, texto: [`Conectado a ${cfgAct.repo}${info.privado ? ' (privado)' : ''}.`, ...avisos].join(' ') });
      await db.ajustes.put({ clave: 'github-token', valor: t });
      setToken('');
      const r = await sincronizarAhora();
      if (r) toast({ kind: 'success', text: `Sincronizado: ${r.bajados} bajados, ${r.subidos} subidos` });
    } catch (e) {
      setPrueba({ ok: false, texto: explicarError(e, cfgAct.repo) });
    } finally { setProbando(false); }
  };

  const olvidar = async () => {
    await db.ajustes.delete('github-token');
    useSync.getState().set({ estado: 'sin-configurar' });
    toast({ kind: 'info', text: 'Token olvidado en este dispositivo. Revócalo también en GitHub si ya no lo usas.' });
  };

  const estadoUI = estado === 'al-dia' ? { icono: <CheckCircle2 className="size-5 text-success" />, texto: 'Sincronizado', detalle: ultima ? hace(ultima) : '' }
    : estado === 'sincronizando' ? { icono: <Loader2 className="size-5 animate-spin text-text-muted" />, texto: 'Sincronizando…', detalle: '' }
    : estado === 'pendiente' ? { icono: <RefreshCw className="size-5 text-text-muted" />, texto: 'Cambios pendientes', detalle: 'se subirán en unos segundos' }
    : estado === 'sin-conexion' ? { icono: <CloudOff className="size-5 text-text-muted" />, texto: 'Sin conexión', detalle: 'tus cambios se guardan aquí y se subirán al volver' }
    : estado === 'error' ? { icono: <AlertTriangle className="size-5 text-danger" />, texto: 'No se pudo sincronizar', detalle: error ?? '' }
    : { icono: <GitBranch className="size-5 text-text-muted" />, texto: 'Sin configurar', detalle: '' };

  const campoRepo = (
    <Input label="Repositorio de datos (privado)" placeholder="usuario/telar-datos" value={repo} onChange={(e) => setRepoTxt(e.target.value)} onBlur={(e) => guardar('repo', e.target.value)}
      hint="Formato usuario/nombre" error={repo && !repoValido ? 'Debe ser usuario/nombre, sin espacios' : undefined} />
  );
  const opcionales = (
    <div className="grid gap-3 sm:grid-cols-2">
      <Input label="Repositorio para publicar (público)" placeholder="usuario/telar-publicadas" defaultValue={cfg.publico} key={`p${cfg.publico}`} onBlur={(e) => guardar('publico', e.target.value)} hint="Opcional, para Compartir → Publicar" />
      <Input label="Nombre de este dispositivo" placeholder="portátil" defaultValue={cfg.dispositivo} key={`d${cfg.dispositivo}`} onBlur={(e) => guardar('dispositivo', e.target.value)} hint="Aparece en los mensajes de los commits" />
    </div>
  );
  const aviso = prueba && (
    <p role={prueba.ok ? 'status' : 'alert'} className={`mt-3 flex items-start gap-2 text-sm ${prueba.ok ? 'text-success' : 'text-danger'}`}>
      {prueba.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0" />}{prueba.texto}
    </p>
  );

  return (
    <section className="border-t border-border py-6" aria-labelledby="gh-h">
      <h2 id="gh-h" className="mb-1 flex items-center gap-2 font-medium"><GitBranch className="size-4" /> Sincronización con GitHub</h2>
      <p className="mb-4 text-sm text-text-muted">Gratis y con archivos tuyos: tus notas se guardan como Markdown en un repositorio privado de tu cuenta, y cada dispositivo sube y baja los cambios solo.</p>

      {tieneToken ? (
        <>
          <div className="flex max-w-xl items-start gap-3 rounded-md border border-border bg-surface p-3" role="status" aria-live="polite">
            {estadoUI.icono}
            <div className="min-w-0 flex-1">
              <p className="font-medium">{estadoUI.texto}{cfg.repo && <span className="font-normal text-text-muted"> · {cfg.repo}</span>}</p>
              {estadoUI.detalle && <p className="text-sm text-text-muted">{estadoUI.detalle}</p>}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button variant="primary" icon={<RefreshCw className="size-4" />} loading={estado === 'sincronizando'} onClick={() => sincronizarAhora()}>Sincronizar ahora</Button>
            <Button variant="ghost" className="text-danger" onClick={olvidar}>Olvidar token</Button>
          </div>
          <details className="mt-4 max-w-xl text-sm">
            <summary className="cursor-pointer text-text-muted">Cambiar repositorio, token o publicación</summary>
            <div className="mt-3 grid gap-3">
              {campoRepo}
              {opcionales}
              <Input label="Token (ya guardado; pega otro para cambiarlo)" type="password" autoComplete="off" placeholder="••••••••" value={token} onChange={(e) => setToken(e.target.value)} />
              <div><Button loading={probando} onClick={conectar}>Probar y sincronizar</Button></div>
            </div>
          </details>
          {aviso}
        </>
      ) : (
        <>
          <ol className="max-w-xl" aria-label="Pasos para conectar GitHub">
            <Paso n={1} titulo="Crea un repositorio privado" hecho={repoValido}>
              <p className="mb-2 text-sm text-text-muted">Escribe tu usuario de GitHub y un nombre. El botón abre GitHub con todo rellenado; solo tienes que pulsar «Create repository».</p>
              {campoRepo}
              <a className="mt-2 inline-flex items-center gap-1 text-sm text-accent underline" href={urlNuevoRepo(repo)} target="_blank" rel="noreferrer">Crear el repositorio en GitHub <ExternalLink className="size-3" /></a>
            </Paso>
            <Paso n={2} titulo="Crea un token solo para ese repositorio" hecho={!!token.trim()}>
              <p className="mb-2 text-sm text-text-muted">El enlace abre el formulario con el nombre, la caducidad (1 año) y el permiso <strong>Contents: Read and write</strong> ya puestos. En «Repository access» elige <strong>Only select repositories</strong> y marca {repoValido ? <code>{repo}</code> : 'tu repositorio'}. Luego «Generate token» y copia el código.</p>
              <a className="inline-flex items-center gap-1 text-sm text-accent underline" href={urlNuevoToken(repoValido ? repo : undefined)} target="_blank" rel="noreferrer">Crear el token en GitHub <ExternalLink className="size-3" /></a>
            </Paso>
            <Paso n={3} titulo="Pega el token y conecta">
              <p className="mb-2 text-sm text-text-muted">Se guarda solo en este navegador y solo se envía a api.github.com.</p>
              <Input label="Token de GitHub" type="password" autoComplete="off" placeholder="github_pat_…" value={token} onChange={(e) => setToken(e.target.value)} />
              <Button className="mt-3" variant="primary" loading={probando} onClick={conectar}>Conectar</Button>
              {aviso}
            </Paso>
          </ol>
          <details className="max-w-xl text-sm">
            <summary className="cursor-pointer text-text-muted">Opcional: publicar páginas y nombre del dispositivo</summary>
            <div className="mt-3">{opcionales}
              <p className="mt-2 text-xs text-text-muted">Para publicar, crea otro repositorio <strong>público</strong> (<a className="text-accent underline" href={urlNuevoRepo(cfg.publico, true)} target="_blank" rel="noreferrer">crearlo</a>), actívale Pages en Settings → Pages (rama <code>main</code>, carpeta raíz) y añádelo también al token.</p>
            </div>
          </details>
        </>
      )}
      {conflictos.length > 0 && (
        <p className="mt-2 rounded-md bg-tag-yellow-bg p-2 text-sm text-tag-yellow-text">
          Hubo conflicto en: {conflictos.join(', ')}. Tu versión se mantuvo y la otra está en una página «(conflicto …)» para que copies lo que quieras.
          <button className="ml-2 underline" onClick={() => useSync.getState().set({ conflictos: [] })}>Entendido</button>
        </p>
      )}
    </section>
  );
}
