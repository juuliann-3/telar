// S24: conectar GitHub (token propio), probar, sincronizar y olvidar.
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CheckCircle2, ExternalLink, GitBranch, RefreshCw } from 'lucide-react';
import { db } from '../data/db';
import { Button, Input } from '../ui/base';
import { useToast } from '../ui/overlays';
import { GitHub } from '../sync/github';
import { sincronizarAhora, useSync } from '../sync/auto';

interface Cfg { repo?: string; publico?: string; dispositivo?: string }

export function GitHubAjustes() {
  const cfg = (useLiveQuery(() => db.ajustes.get('github'), [])?.valor ?? {}) as Cfg;
  const tieneToken = useLiveQuery(() => db.ajustes.get('github-token').then((t) => !!t?.valor), []);
  const { estado, ultima, error, conflictos } = useSync();
  const [token, setToken] = useState('');
  const [prueba, setPrueba] = useState<{ ok: boolean; texto: string } | null>(null);
  const [probando, setProbando] = useState(false);
  const toast = useToast();
  // leer y escribir en la misma transacción: si se guardan varios campos seguidos, no se pisan
  const guardar = (k: keyof Cfg, v: string) => db.transaction('rw', db.ajustes, async () => {
    const actual = ((await db.ajustes.get('github'))?.valor ?? {}) as Cfg;
    await db.ajustes.put({ clave: 'github', valor: { ...actual, [k]: v.trim() } });
  });

  const conectar = async () => {
    setProbando(true); setPrueba(null);
    const t = token.trim() || ((await db.ajustes.get('github-token'))?.valor as string | undefined) || '';
    try {
      const cfgAct = ((await db.ajustes.get('github'))?.valor ?? {}) as Cfg;
      Object.assign(cfg, cfgAct);
      if (!cfg.repo) throw new Error('Escribe el repositorio de datos (usuario/notas-datos)');
      if (!t) throw new Error('Pega tu token de GitHub');
      const info = await new GitHub(t, cfg.repo).comprobar();
      if (!info.escritura) throw new Error('El token puede leer el repositorio pero no escribir en él. Dale permiso «Contents: Read and write».');
      if (!info.privado) setPrueba({ ok: true, texto: 'Conectado. Ojo: el repositorio de datos es PÚBLICO; cualquiera puede leer tus notas. Hazlo privado en GitHub.' });
      else setPrueba({ ok: true, texto: `Conectado a ${cfg.repo} (privado, rama ${info.rama}).` });
      if (cfg.publico) {
        const p = await new GitHub(t, cfg.publico).comprobar().catch(() => null);
        if (!p) setPrueba((x) => ({ ok: true, texto: `${x?.texto ?? ''} No se puede acceder a ${cfg.publico}: publicar no funcionará hasta que el token tenga acceso.` }));
        else if (p.privado) setPrueba((x) => ({ ok: true, texto: `${x?.texto ?? ''} ${cfg.publico} es privado: GitHub Pages gratis necesita que sea público.` }));
      }
      await db.ajustes.put({ clave: 'github-token', valor: t });
      setToken('');
      const r = await sincronizarAhora();
      if (r) toast({ kind: 'success', text: `Sincronizado: ${r.bajados} bajados, ${r.subidos} subidos` });
    } catch (e) {
      setPrueba({ ok: false, texto: e instanceof Error ? e.message : 'No se pudo conectar' });
    } finally { setProbando(false); }
  };

  const olvidar = async () => {
    await db.ajustes.delete('github-token');
    useSync.getState().set({ estado: 'sin-configurar' });
    toast({ kind: 'info', text: 'Token olvidado en este dispositivo. Revócalo también en GitHub si ya no lo usas.' });
  };

  return (
    <section className="border-t border-border py-6" aria-labelledby="gh-h">
      <h2 id="gh-h" className="mb-1 flex items-center gap-2 font-medium"><GitBranch className="size-4" /> Sincronización con GitHub</h2>
      <p className="mb-4 text-sm text-text-muted">Tus notas se guardan como archivos Markdown en un repositorio privado tuyo. Cada dispositivo sube y baja los cambios solo.</p>

      <details className="mb-4 rounded-md border border-border bg-surface p-3 text-sm">
        <summary className="cursor-pointer font-medium">Cómo prepararlo (5 minutos, una vez)</summary>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-text-muted">
          <li>En GitHub, crea un repositorio <strong>privado</strong> vacío, por ejemplo <code>notas-datos</code>.</li>
          <li>Si quieres publicar páginas, crea otro <strong>público</strong>, por ejemplo <code>notas-publicadas</code>, y en su Settings → Pages elige «Deploy from a branch», rama <code>main</code>, carpeta <code>/ (root)</code>.</li>
          <li>Crea un token <em>fine-grained</em>: Settings → Developer settings → Fine-grained tokens. En «Repository access» elige solo esos dos repositorios; en permisos, <strong>Contents: Read and write</strong>. Nada más.</li>
          <li>Pégalo aquí abajo. Se guarda solo en este navegador; no viaja a ningún sitio salvo a api.github.com.</li>
        </ol>
        <a className="mt-2 inline-flex items-center gap-1 text-accent underline" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">Crear token en GitHub <ExternalLink className="size-3" /></a>
      </details>

      <div className="grid max-w-xl gap-3 sm:grid-cols-2">
        <Input label="Repositorio de datos (privado)" placeholder="usuario/notas-datos" defaultValue={cfg.repo} key={`r${cfg.repo}`} onBlur={(e) => guardar('repo', e.target.value)} hint="Formato usuario/repositorio" />
        <Input label="Repositorio para publicar (público)" placeholder="usuario/notas-publicadas" defaultValue={cfg.publico} key={`p${cfg.publico}`} onBlur={(e) => guardar('publico', e.target.value)} hint="Opcional" />
        <Input label="Nombre de este dispositivo" placeholder="portátil" defaultValue={cfg.dispositivo} key={`d${cfg.dispositivo}`} onBlur={(e) => guardar('dispositivo', e.target.value)} hint="Aparece en los mensajes de los commits" />
        <Input label={tieneToken ? 'Token (ya guardado; pega otro para cambiarlo)' : 'Token de GitHub'} type="password" autoComplete="off" placeholder={tieneToken ? '••••••••' : 'github_pat_…'} value={token} onChange={(e) => setToken(e.target.value)} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant="primary" loading={probando} onClick={conectar}>{tieneToken ? 'Probar y sincronizar' : 'Conectar'}</Button>
        {tieneToken && <Button icon={<RefreshCw className="size-4" />} loading={estado === 'sincronizando'} onClick={() => sincronizarAhora()}>Sincronizar ahora</Button>}
        {tieneToken && <Button variant="ghost" className="text-danger" onClick={olvidar}>Olvidar token</Button>}
      </div>
      {prueba && <p role="status" className={`mt-3 flex items-start gap-2 text-sm ${prueba.ok ? 'text-success' : 'text-danger'}`}>{prueba.ok && <CheckCircle2 className="mt-0.5 size-4 shrink-0" />}{prueba.texto}</p>}
      {tieneToken && (
        <p className="mt-3 text-xs text-text-muted">
          Estado: {estado === 'al-dia' ? 'al día' : estado === 'sincronizando' ? 'sincronizando…' : estado === 'pendiente' ? 'cambios pendientes' : estado === 'sin-conexion' ? 'sin conexión' : estado === 'error' ? `error (${error})` : 'sin configurar'}
          {ultima ? ` · última vez ${new Date(ultima).toLocaleString('es-ES')}` : ''}
        </p>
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
