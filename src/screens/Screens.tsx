// Pantallas pequeñas: S01, inicio, S18, S19, S22, S23, S24/S25 y las que aún son esqueleto (S08, S17, S21).
import { useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, CalendarDays, Clock, Download, FilePlus2, FileStack, Hash, Inbox, LayoutGrid, Network, Plus, RotateCcw, Trash2, GitBranch, Monitor, Moon, Sun, Globe } from 'lucide-react';
import { db, type Pagina } from '../data/db';
import { abrirDiaria, borrarDefinitivo, borrarEspacio, crearEspacio, crearPagina, exportarZip, reindexarEspacio, renombrarEspacio, restaurar, vaciarPapelera } from '../data/repo';
import { Button, Input, Pill } from '../ui/base';
import { Dialog, useToast } from '../ui/overlays';
import { EmptyState } from '../ui/db';
import { cn } from '../ui/cn';
import { useEstado, type Tema } from '../lib/estado';
import { href, ir } from '../lib/router';
import Shell from '../shell/Shell';

const Titulo = ({ children, sub }: { children: ReactNode; sub?: ReactNode }) => (
  <div className="mb-6"><h1 className="text-h1">{children}</h1>{sub && <p className="mt-1 text-sm text-text-muted">{sub}</p>}</div>
);
const Pagina_ = ({ children, ancho }: { children: ReactNode; ancho?: boolean }) => (
  <div className={cn('mx-auto px-5 pb-24 pt-8 md:px-12 lg:pt-14', ancho ? 'max-w-(--layout-content-wide)' : 'max-w-(--layout-content)')}>{children}</div>
);
const Fila = ({ p, extra }: { p: Pagina; extra?: ReactNode }) => (
  <li className="flex items-center gap-2 border-b border-border py-2 last:border-0">
    <a href={href({ s: 'pagina', esp: p.espacioId, id: p.id })} className="flex min-w-0 flex-1 items-center gap-2 hover:underline">
      <span className="w-5 text-center">{p.icono ?? '📄'}</span>
      <span className="truncate">{p.titulo || 'Sin título'}</span>
    </a>
    {extra}
  </li>
);
const fecha = (t: number) => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });

/* ---------------- S01 Selector de espacios ---------------- */
export function Espacios() {
  const espacios = useLiveQuery(() => db.espacios.toArray(), []);
  const [nombre, setNombre] = useState('');
  const [ejemplos, setEjemplos] = useState(true);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { document.title = 'Espacios · Notas'; }, []);
  const crear = async () => {
    setCreando(true); setError('');
    try { const e = await crearEspacio(nombre || 'Mis notas', ejemplos); ir({ s: 'inicio', esp: e.id }); }
    catch { setError('No se pudo crear el espacio. ¿El navegador permite guardar datos en este sitio?'); }
    finally { setCreando(false); }
  };
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-12">
      <h1 className="text-h1">Tus espacios</h1>
      <p className="mt-1 text-sm text-text-muted">Cada espacio es una carpeta de notas independiente.</p>
      {espacios === undefined ? <div className="mt-6 h-24 animate-pulse rounded-lg bg-surface" /> : espacios.length > 0 && (
        <ul className="mt-6 overflow-hidden rounded-lg border border-border">
          {espacios.map((e) => (
            <li key={e.id} className="border-b border-border last:border-0">
              <a href={href({ s: 'inicio', esp: e.id })} className="flex items-center gap-3 px-4 py-3 hover:bg-surface">
                <span className="flex size-8 items-center justify-center rounded-md bg-accent font-semibold text-on-accent">{e.nombre.slice(0, 1).toUpperCase()}</span>
                <span className="flex-1"><span className="block font-medium">{e.nombre}</span><span className="text-xs text-text-muted">Creado el {fecha(e.creadoEn)}</span></span>
                <ArrowRight className="size-4 text-text-muted" />
              </a>
            </li>
          ))}
        </ul>
      )}
      <form className="mt-8 flex flex-col gap-3 rounded-lg border border-border p-4" onSubmit={(e) => { e.preventDefault(); crear(); }}>
        <h2 className="font-medium">{espacios?.length ? 'Crear otro espacio' : 'Crea tu primer espacio'}</h2>
        <Input label="Nombre" placeholder="Mis notas" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={60} error={error || undefined} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ejemplos} onChange={(e) => setEjemplos(e.target.checked)} className="size-4 accent-(--accent)" /> Incluir páginas de ejemplo</label>
        <Button variant="primary" loading={creando} icon={<Plus className="size-4" />}>Crear espacio</Button>
      </form>
      <p className="mt-6 text-center text-xs text-text-muted">Tus notas se guardan en este navegador. La sincronización con GitHub se configura en Ajustes.</p>
    </main>
  );
}

/* ---------------- Inicio del espacio: recientes ---------------- */
export function Inicio({ esp }: { esp: string }) {
  const ps = useLiveQuery(() => db.paginas.where('espacioId').equals(esp).toArray(), [esp]);
  const espacio = useLiveQuery(() => db.espacios.get(esp), [esp]);
  useEffect(() => { document.title = `${espacio?.nombre ?? 'Inicio'} · Notas`; }, [espacio]);
  const vivas = (ps ?? []).filter((p) => !p.enPapeleraEn && !p.esPlantilla);
  const recientes = [...vivas].sort((a, b) => (b.vistaEn ?? b.actualizadoEn) - (a.vistaEn ?? a.actualizadoEn)).slice(0, 12);
  const nueva = async () => { const p = await crearPagina({ espacioId: esp }); ir({ s: 'pagina', esp, id: p.id }); };
  const hora = new Date().getHours();
  return (
    <Shell esp={esp} header={<span className="px-1.5 text-sm text-text-muted">Inicio</span>}>
      <Pagina_>
        <Titulo sub={espacio?.nombre}>{hora < 6 ? 'Buenas noches' : hora < 14 ? 'Buenos días' : hora < 21 ? 'Buenas tardes' : 'Buenas noches'}</Titulo>
        <div className="mb-8 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { icon: <FilePlus2 />, label: 'Nueva página', run: nueva },
            { icon: <Sun />, label: 'Nota de hoy', run: async () => { const p = await abrirDiaria(esp); ir({ s: 'pagina', esp, id: p.id }); } },
            { icon: <CalendarDays />, label: 'Calendario', run: () => ir({ s: 'calendario', esp }) },
            { icon: <Network />, label: 'Grafo', run: () => ir({ s: 'grafo', esp }) },
          ].map((a) => (
            <button key={a.label} onClick={a.run} className="flex flex-col items-start gap-2 rounded-lg border border-border p-3 text-left text-sm hover:bg-surface [&_svg]:size-5 [&_svg]:text-text-muted">{a.icon}{a.label}</button>
          ))}
        </div>
        <h2 className="mb-2 flex items-center gap-2 text-sm font-medium text-text-muted"><Clock className="size-4" /> Recientes</h2>
        {ps === undefined ? <div className="h-40 animate-pulse rounded-lg bg-surface" /> : recientes.length ? (
          <ul>{recientes.map((p) => <Fila key={p.id} p={p} extra={<span className="text-xs text-text-muted">{fecha(p.vistaEn ?? p.actualizadoEn)}</span>} />)}</ul>
        ) : <EmptyState icon={<FilePlus2 />} title="Todavía no hay páginas" text="Empieza con una página en blanco." action={<Button variant="primary" onClick={nueva}>Nueva página</Button>} />}
      </Pagina_>
    </Shell>
  );
}

/* ---------------- S18 Nota diaria (redirige a la página del día) ---------------- */
export function Diario({ esp, fecha: f }: { esp: string; fecha: string }) {
  useEffect(() => {
    const ok = /^\d{4}-\d{2}-\d{2}$/.test(f);
    abrirDiaria(esp, ok ? f : undefined).then((p) => location.replace(href({ s: 'pagina', esp, id: p.id })));
  }, [esp, f]);
  return <Shell esp={esp}><div className="p-12 text-sm text-text-muted">Abriendo la nota del día…</div></Shell>;
}

/* ---------------- S19 Plantillas ---------------- */
export function Plantillas({ esp }: { esp: string }) {
  const ts = useLiveQuery(() => db.paginas.where('[espacioId+esPlantilla]').equals([esp, 1]).toArray(), [esp]);
  const espacio = useLiveQuery(() => db.espacios.get(esp), [esp]);
  const vivas = (ts ?? []).filter((t) => !t.enPapeleraEn);
  const nueva = async () => { const p = await crearPagina({ espacioId: esp, esPlantilla: true, titulo: 'Nueva plantilla' }); ir({ s: 'pagina', esp, id: p.id }); };
  const usar = async (t: Pagina) => { const p = await crearPagina({ espacioId: esp, titulo: t.titulo === 'Diario' ? '' : t.titulo, plantillaId: t.id }); ir({ s: 'pagina', esp, id: p.id }); };
  const setDiaria = (id?: string) => espacio && db.espacios.update(esp, { ajustes: { ...espacio.ajustes, plantillaDiariaId: id } });
  return (
    <Shell esp={esp} header={<span className="px-1.5 text-sm text-text-muted">Plantillas</span>}>
      <Pagina_>
        <Titulo sub={<>Páginas modelo. Usa <code className="rounded-xs bg-surface px-1">{'{{fecha}}'}</code>, <code className="rounded-xs bg-surface px-1">{'{{hora}}'}</code> y <code className="rounded-xs bg-surface px-1">{'{{titulo}}'}</code> y se rellenarán al crear.</>}>Plantillas</Titulo>
        <Button variant="primary" icon={<Plus className="size-4" />} onClick={nueva}>Nueva plantilla</Button>
        {ts === undefined ? null : vivas.length ? (
          <ul className="mt-6">
            {vivas.map((t) => (
              <Fila key={t.id} p={t} extra={<>
                {espacio?.ajustes.plantillaDiariaId === t.id
                  ? <button onClick={() => setDiaria(undefined)}><Pill color="green">Plantilla diaria ✓</Pill></button>
                  : <Button size="sm" variant="ghost" onClick={() => setDiaria(t.id)}>Usar para el diario</Button>}
                <Button size="sm" onClick={() => usar(t)}>Crear página</Button>
              </>} />
            ))}
          </ul>
        ) : <EmptyState icon={<FileStack />} title="Sin plantillas" text="Crea una para no empezar siempre de cero." />}
      </Pagina_>
    </Shell>
  );
}

/* ---------------- S22 Etiquetas ---------------- */
export function Etiquetas({ esp, tag }: { esp: string; tag?: string }) {
  const todas = useLiveQuery(() => db.etiquetas.where('espacioId').equals(esp).toArray(), [esp]);
  const ps = useLiveQuery(() => db.paginas.where('espacioId').equals(esp).toArray(), [esp]) ?? [];
  const cuenta = new Map<string, number>();
  for (const t of todas ?? []) cuenta.set(t.etiqueta, (cuenta.get(t.etiqueta) ?? 0) + 1);
  const ordenadas = [...cuenta.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es'));
  const ids = new Set((todas ?? []).filter((t) => tag && (t.etiqueta === tag || t.etiqueta.startsWith(tag + '/'))).map((t) => t.paginaId));
  const marcadas = ps.filter((p) => ids.has(p.id) && !p.enPapeleraEn);
  return (
    <Shell esp={esp} header={<nav className="flex items-center gap-1 px-1.5 text-sm text-text-muted"><a href={href({ s: 'etiquetas', esp })} className="hover:text-text">Etiquetas</a>{tag && <><span>/</span><span className="text-text">#{tag}</span></>}</nav>}>
      <Pagina_>
        <Titulo sub={tag ? `${marcadas.length} página(s), incluidas las subetiquetas` : 'Escribe #algo en cualquier página para etiquetarla. Las barras crean subetiquetas: #proyecto/web.'}>{tag ? `#${tag}` : 'Etiquetas'}</Titulo>
        {todas === undefined ? <div className="h-24 animate-pulse rounded-lg bg-surface" /> : !ordenadas.length ? (
          <EmptyState icon={<Hash />} title="Aún no hay etiquetas" text="Aparecerán aquí en cuanto escribas la primera." />
        ) : tag ? (
          marcadas.length ? <ul>{marcadas.map((p) => <Fila key={p.id} p={p} />)}</ul> : <EmptyState icon={<Hash />} title="Ninguna página con esta etiqueta" />
        ) : (
          <ul className="flex flex-col">
            {ordenadas.map(([t, n]) => (
              <li key={t}>
                <a href={href({ s: 'etiquetas', esp, tag: t })} className="flex items-center gap-2 rounded-sm py-1.5 hover:bg-surface" style={{ paddingLeft: 4 + (t.split('/').length - 1) * 20 }}>
                  <Pill color="purple" shape="pill">#{t}</Pill><span className="text-xs text-text-muted">{n}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </Pagina_>
    </Shell>
  );
}

/* ---------------- S23 Papelera ---------------- */
export function Papelera({ esp }: { esp: string }) {
  const ps = useLiveQuery(() => db.paginas.where('espacioId').equals(esp).toArray(), [esp]);
  const [confirmar, setConfirmar] = useState(false);
  const toast = useToast();
  const borradas = (ps ?? []).filter((p) => p.enPapeleraEn).sort((a, b) => b.enPapeleraEn! - a.enPapeleraEn!);
  // solo las "raíz" del borrado (las subpáginas van con su madre)
  const raiz = borradas.filter((p) => !borradas.some((q) => q.id === p.padreId && q.enPapeleraEn === p.enPapeleraEn));
  const dias = (t: number) => Math.max(0, 30 - Math.floor((Date.now() - t) / 864e5));
  return (
    <Shell esp={esp} header={<span className="px-1.5 text-sm text-text-muted">Papelera</span>}>
      <Pagina_>
        <Titulo sub="Lo borrado se guarda 30 días y después desaparece.">Papelera</Titulo>
        {raiz.length > 0 && <Button variant="danger" size="sm" icon={<Trash2 className="size-4" />} onClick={() => setConfirmar(true)}>Vaciar papelera</Button>}
        {ps === undefined ? null : raiz.length ? (
          <ul className="mt-4">
            {raiz.map((p) => {
              const subs = borradas.filter((q) => q.enPapeleraEn === p.enPapeleraEn && q.id !== p.id).length;
              return (
                <Fila key={p.id} p={p} extra={<>
                  <span className="hidden text-xs text-text-muted sm:inline">{subs ? `+${subs} subpágina(s) · ` : ''}quedan {dias(p.enPapeleraEn!)} días</span>
                  <Button size="sm" icon={<RotateCcw className="size-3.5" />} onClick={async () => { await restaurar(p.id); toast({ kind: 'success', text: 'Restaurada' }); }}>Restaurar</Button>
                  <Button size="sm" variant="ghost" aria-label={`Borrar del todo ${p.titulo}`} onClick={async () => { if (confirm(`¿Borrar «${p.titulo || 'Sin título'}» del todo? No se puede deshacer.`)) await borrarDefinitivo(p.id); }}><Trash2 className="size-4" /></Button>
                </>} />
              );
            })}
          </ul>
        ) : <EmptyState icon={<Inbox />} title="La papelera está vacía" text="Lo que borres se quedará aquí 30 días por si te arrepientes." />}
        <Dialog open={confirmar} onOpenChange={setConfirmar} title="¿Vaciar la papelera?" description={`Se borrarán ${borradas.length} página(s) para siempre. No se puede deshacer.`}
          footer={<><Button variant="ghost" onClick={() => setConfirmar(false)}>Cancelar</Button><Button variant="danger" onClick={async () => { const n = await vaciarPapelera(esp); setConfirmar(false); toast({ kind: 'success', text: `${n} página(s) borradas` }); }}>Vaciar</Button></>}>
          <span />
        </Dialog>
      </Pagina_>
    </Shell>
  );
}

/* ---------------- S24 Ajustes (+ S25 exportar) ---------------- */
export function Ajustes({ esp }: { esp?: string }) {
  const { tema, setTema } = useEstado();
  const espacio = useLiveQuery(() => (esp ? db.espacios.get(esp) : undefined), [esp]);
  const gh = useLiveQuery(() => db.ajustes.get('github'), []);
  const toast = useToast();
  const [borrar, setBorrar] = useState(false);
  const temas: { v: Tema; l: string; i: ReactNode }[] = [{ v: 'claro', l: 'Claro', i: <Sun /> }, { v: 'oscuro', l: 'Oscuro', i: <Moon /> }, { v: 'sistema', l: 'Sistema', i: <Monitor /> }];
  const ghv = (gh?.valor ?? {}) as { repo?: string; publico?: string; dispositivo?: string };
  const guardarGh = (k: string, v: string) => db.ajustes.put({ clave: 'github', valor: { ...ghv, [k]: v } });

  const contenido = (
    <Pagina_>
      <Titulo>Ajustes</Titulo>
      <section className="border-t border-border py-6">
        <h2 className="mb-3 font-medium">Apariencia</h2>
        <div role="radiogroup" aria-label="Tema" className="inline-flex rounded-md border border-border p-0.5">
          {temas.map((t) => (
            <button key={t.v} role="radio" aria-checked={tema === t.v} onClick={() => setTema(t.v)}
              className={cn('flex h-8 items-center gap-2 rounded-sm px-3 text-sm [&_svg]:size-4', tema === t.v ? 'bg-surface-active text-text' : 'text-text-muted hover:text-text')}>{t.i}{t.l}</button>
          ))}
        </div>
      </section>
      {esp && espacio && (
        <section className="border-t border-border py-6">
          <h2 className="mb-3 font-medium">Este espacio</h2>
          <div className="max-w-sm"><Input label="Nombre del espacio" defaultValue={espacio.nombre} key={espacio.nombre} onBlur={(e) => renombrarEspacio(esp, e.target.value)} /></div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button icon={<Download className="size-4" />} onClick={async () => {
              const b = await exportarZip(esp); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${espacio.nombre}.zip`; a.click(); URL.revokeObjectURL(a.href);
            }}>Exportar a .zip (Markdown)</Button>
            <Button onClick={async () => { await reindexarEspacio(esp); toast({ kind: 'success', text: 'Índices reconstruidos' }); }}>Reindexar enlaces y etiquetas</Button>
            <Button variant="ghost" className="text-danger" icon={<Trash2 className="size-4" />} onClick={() => setBorrar(true)}>Borrar espacio</Button>
          </div>
          <p className="mt-2 text-xs text-text-muted">El .zip tiene la misma estructura de carpetas que tendrá tu repositorio: puedes abrirlo con cualquier editor de Markdown.</p>
        </section>
      )}
      <section className="border-t border-border py-6">
        <h2 className="mb-1 flex items-center gap-2 font-medium"><GitBranch className="size-4" /> Sincronización con GitHub</h2>
        <p className="mb-4 text-sm text-text-muted">Se activa en el siguiente paso de la construcción. Puedes dejar los datos preparados; el token se pedirá entonces y solo se guardará en este dispositivo.</p>
        <div className="grid max-w-xl gap-3 sm:grid-cols-2">
          <Input label="Repositorio de datos (privado)" placeholder="usuario/notas-datos" defaultValue={ghv.repo} onBlur={(e) => guardarGh('repo', e.target.value.trim())} hint="Formato usuario/repositorio" />
          <Input label="Repositorio para publicar (público)" placeholder="usuario/notas-publicadas" defaultValue={ghv.publico} onBlur={(e) => guardarGh('publico', e.target.value.trim())} />
          <Input label="Nombre de este dispositivo" placeholder="portátil" defaultValue={ghv.dispositivo} onBlur={(e) => guardarGh('dispositivo', e.target.value.trim())} hint="Aparece en los mensajes de los commits" />
        </div>
      </section>
      <section className="border-t border-border py-6">
        <h2 className="mb-1 flex items-center gap-2 font-medium"><Globe className="size-4" /> Importar</h2>
        <p className="text-sm text-text-muted">Importar una bóveda de Obsidian o una exportación de Notion llegará más adelante (están en la lista de funciones «importantes»).</p>
      </section>
      <p className="border-t border-border pt-6 text-xs text-text-muted"><a className="underline" href="#/design">Sistema de diseño</a> · <a className="underline" href="#/">Todos los espacios</a></p>
      {esp && (
        <Dialog open={borrar} onOpenChange={setBorrar} title="¿Borrar este espacio?" description="Se borran todas sus páginas de este navegador. Exporta antes si quieres una copia."
          footer={<><Button variant="ghost" onClick={() => setBorrar(false)}>Cancelar</Button><Button variant="danger" onClick={async () => { await borrarEspacio(esp); ir({ s: 'espacios' }); }}>Borrar espacio</Button></>}>
          <span />
        </Dialog>
      )}
    </Pagina_>
  );
  return esp ? <Shell esp={esp} header={<span className="px-1.5 text-sm text-text-muted">Ajustes</span>}>{contenido}</Shell> : <main>{contenido}</main>;
}

/* ---------------- Esqueletos de las pantallas de los siguientes hitos ---------------- */
export function Pendiente({ esp, titulo, icono, texto, hito }: { esp: string; titulo: string; icono: ReactNode; texto: string; hito: string }) {
  return (
    <Shell esp={esp} header={<span className="px-1.5 text-sm text-text-muted">{titulo}</span>}>
      <Pagina_><EmptyState icon={icono} title={`${titulo}: en construcción`} text={`${texto} Llega en el ${hito}.`} action={<Button onClick={() => ir({ s: 'inicio', esp })}>Volver al inicio</Button>} /></Pagina_>
    </Shell>
  );
}
export const GrafoPendiente = ({ esp }: { esp: string }) => <Pendiente esp={esp} titulo="Grafo" icono={<Network />} texto="Verás todas tus páginas como nodos unidos por sus enlaces." hito="hito 6 (funciones importantes)" />;
export const CalendarioPendiente = ({ esp }: { esp: string }) => (
  <Shell esp={esp} header={<span className="px-1.5 text-sm text-text-muted">Calendario</span>}>
    <Pagina_>
      <EmptyState icon={<CalendarDays />} title="Calendario: en construcción" text="Mostrará las notas diarias y todo lo que tenga fecha en tus bases de datos. Llega en el hito 4. De momento puedes abrir la nota de hoy." action={<Button variant="primary" onClick={() => ir({ s: 'diario', esp, fecha: '' })}>Abrir la nota de hoy</Button>} />
    </Pagina_>
  </Shell>
);
export const PublicadaPendiente = () => (
  <main className="flex min-h-dvh items-center justify-center p-6"><EmptyState icon={<LayoutGrid />} title="Página publicada" text="Las páginas públicas se servirán desde tu repositorio notas-publicadas cuando se active la publicación." /></main>
);
