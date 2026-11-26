// S04 Editor de página (+ cabecera de la página y panel S07).
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Copy, Download, FileStack, Link2, MoreHorizontal, PanelRight, Plus, RotateCcw, Share2, Smile, Star, Trash2, X } from 'lucide-react';
import { db, type Pagina } from '../data/db';
import { actualizarPagina, aPapelera, archivoDe, borrarDefinitivo, crearPagina, duplicarPagina, guardarCuerpo, renombrarPagina, restaurar, aplicarVariables } from '../data/repo';
import { Button, IconButton, Pill, Tooltip } from '../ui/base';
import { Menu, Popover, useToast } from '../ui/overlays';
import { EmptyState } from '../ui/db';
import { bufferTitulo, teclado, useEstado } from '../lib/estado';
import { href, ir } from '../lib/router';
import { AnadirPortada, Portada } from './Portada';
import { usePestanas } from '../lib/pestanas';
import Shell from '../shell/Shell';
import { PanelPagina } from './PanelPagina';
import { Compartir } from './Compartir';
import { RegistroProps } from './base/Registro';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { fechaISO, normalizar } from '../data/text';
import { abrirDiaria } from '../data/repo';
import { nombreArchivo } from '../data/text';

import Editor from '../editor/Editor';
const BaseView = lazy(() => import('./base/BaseView'));

const EMOJIS = '📄📝📌📎📚📖🗂️🗓️📅✅☑️⭐💡🔥🚀🎯🧠🧪📐🧮💻🛠️⚙️🌐🏠🎓💼🎨🎵🎮🏃🍳🌱✈️🧳💬❤️🙏🌙☀️'.match(/\p{Extended_Pictographic}️?/gu)!;

function haceCuanto(t: number) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 10) return 'ahora mismo';
  if (s < 60) return `hace ${s} s`;
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
}

function Migas({ p, todas }: { p: Pagina; todas: Pagina[] }) {
  const porId = new Map(todas.map((x) => [x.id, x]));
  const cadena: Pagina[] = [];
  let cur: Pagina | undefined = p;
  while (cur) { cadena.unshift(cur); cur = cur.padreId ? porId.get(cur.padreId) : undefined; }
  const pre = p.esPlantilla ? [{ label: 'Plantillas', to: href({ s: 'plantillas', esp: p.espacioId }) }] : p.fechaDiaria ? [{ label: 'Calendario', to: href({ s: 'calendario', esp: p.espacioId }) }] : [];
  return (
    <nav aria-label="Ruta" className="flex min-w-0 items-center gap-0.5 text-sm text-text-muted">
      {pre.map((x) => <a key={x.label} href={x.to} className="shrink-0 rounded-xs px-1.5 py-0.5 hover:bg-surface-hover">{x.label}<span className="pl-1.5">/</span></a>)}
      {cadena.map((c, i) => (
        <span key={c.id} className="flex min-w-0 items-center">
          {i > 0 && <span className="px-0.5">/</span>}
          <a href={href({ s: 'pagina', esp: c.espacioId, id: c.id })} aria-current={c.id === p.id ? 'page' : undefined}
            className={`truncate rounded-xs px-1.5 py-0.5 hover:bg-surface-hover ${c.id === p.id ? 'text-text' : ''} ${i < cadena.length - 2 ? 'hidden sm:block' : ''}`}>
            {c.icono ? `${c.icono} ` : ''}{c.titulo || 'Sin título'}
          </a>
        </span>
      ))}
    </nav>
  );
}

/** Pasa el foco del título al editor. Si el editor aún se está cargando, el título se suelta igualmente
 *  (para que lo que se escriba no acabe en él) y el foco llega en cuanto el editor aparece. */
function enfocarEditor(titulo: HTMLElement, conBuffer = false) {
  titulo.blur();
  const t0 = performance.now();
  const intentar = () => {
    const ed = document.querySelector<HTMLElement>('.editor-notas [contenteditable="true"]');
    if (ed && (!conBuffer || teclado.escribir)) {
      ed.focus();
      // lo que se tecleó para el cuerpo mientras cargaba: entra como si fuera a mano (así funcionan «- [] », «# »…)
      if (conBuffer) { const t = bufferTitulo.tomarCuerpo(); if (t) teclado.escribir?.(t); }
      return;
    }
    if (performance.now() - t0 < 5000) requestAnimationFrame(intentar);
    else if (conBuffer) bufferTitulo.parar();
  };
  intentar();
}

function Titulo({ p }: { p: Pagina }) {
  const [v, setV] = useState(p.titulo);
  const toast = useToast();
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setV(p.titulo), [p.id, p.titulo]);
  useEffect(() => {
    const el = ref.current;
    if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }
  }, [v]);
  // página nueva: el foco va al título
  useEffect(() => {
    if (!p.titulo && !p.cuerpo && Date.now() - p.creadoEn < 4000) {
      const { titulo, enter } = bufferTitulo.tomar();
      if (titulo) setV(titulo);
      const el = ref.current;
      if (enter) {
        // ya se pulsó Enter en el título: guardarlo y seguir en el cuerpo
        if (titulo.trim()) renombrarPagina(p.id, titulo);
        if (el) enfocarEditor(el, true); else bufferTitulo.parar();
      } else if (el) { el.focus(); requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length)); }
    } else bufferTitulo.parar();
  }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const confirmar = async () => {
    if (v.trim() === p.titulo) return;
    const n = await renombrarPagina(p.id, v);
    if (n) toast({ kind: 'info', text: `Enlaces actualizados en ${n} página${n > 1 ? 's' : ''}` });
  };
  return (
    <textarea
      ref={ref}
      rows={1}
      value={v}
      readOnly={!!p.fechaDiaria || !!p.enPapeleraEn}
      onChange={(e) => setV(e.target.value.replace(/\n/g, ''))}
      onBlur={confirmar}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); confirmar(); enfocarEditor(e.currentTarget); }
        if (e.key === 'Escape') { setV(p.titulo); (e.target as HTMLTextAreaElement).blur(); }
      }}
      placeholder="Sin título"
      aria-label="Título de la página"
      className="w-full resize-none overflow-hidden bg-transparent text-title tracking-tight outline-none placeholder:text-text-muted focus-visible:outline-none"
    />
  );
}

function Propiedades({ p }: { p: Pagina }) {
  const [nueva, setNueva] = useState('');
  const props = Object.entries(p.propiedades);
  const set = (k: string, v: unknown) => actualizarPagina(p.id, { propiedades: { ...p.propiedades, [k]: v } });
  const quitar = (k: string) => { const n = { ...p.propiedades }; delete n[k]; actualizarPagina(p.id, { propiedades: n }); };
  const tags = Array.isArray(p.propiedades.tags) ? (p.propiedades.tags as unknown[]).map(String) : null;
  if (!props.length && p.enPapeleraEn) return null;
  return (
    <div className="my-3 flex flex-col gap-0.5 text-sm" aria-label="Propiedades">
      {props.map(([k, v]) => (
        <div key={k} className="group grid grid-cols-[minmax(90px,160px)_1fr_auto] items-center gap-1">
          <span className="truncate px-1.5 text-text-muted">{k === 'tags' ? 'Etiquetas' : k}</span>
          {k === 'tags' && tags ? (
            <div className="flex min-h-7 flex-wrap items-center gap-1 px-1.5">
              {tags.map((t) => <a key={t} href={href({ s: 'etiquetas', esp: p.espacioId, tag: t })}><Pill color="purple">#{t}</Pill></a>)}
              <input aria-label="Añadir etiqueta" placeholder="+ etiqueta" className="w-24 bg-transparent text-sm outline-none placeholder:text-text-muted"
                onKeyDown={(e) => { const el = e.target as HTMLInputElement; if (e.key === 'Enter' && el.value.trim()) { set('tags', [...tags, el.value.trim().replace(/^#/, '')]); el.value = ''; } }} />
            </div>
          ) : (
            <input
              defaultValue={Array.isArray(v) ? v.join(', ') : v == null ? '' : String(v)}
              key={`${p.id}-${k}-${String(v)}`}
              aria-label={k}
              onBlur={(e) => { const nv = e.target.value; if (nv !== String(v ?? '')) set(k, Array.isArray(v) ? nv.split(',').map((x) => x.trim()).filter(Boolean) : nv); }}
              placeholder="Vacío"
              className="h-7 min-w-0 rounded-sm bg-transparent px-1.5 outline-none placeholder:text-text-muted hover:bg-surface-hover focus:bg-surface-hover"
            />
          )}
          <IconButton size="sm" label={`Quitar propiedad ${k}`} className="opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => quitar(k)}><X /></IconButton>
        </div>
      ))}
      {!p.enPapeleraEn && (
        <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); const k = nueva.trim().toLowerCase().replace(/\s+/g, '_'); if (k && !(k in p.propiedades)) set(k, k === 'tags' ? [] : ''); setNueva(''); }}>
          <Plus className="ml-1.5 size-3.5 text-text-muted" />
          <input value={nueva} onChange={(e) => setNueva(e.target.value)} aria-label="Nombre de la nueva propiedad" placeholder="Añadir propiedad (Enter)"
            className="h-7 w-56 bg-transparent px-1 text-text-muted outline-none placeholder:text-text-muted" />
        </form>
      )}
    </div>
  );
}

function SugerirPlantilla({ p }: { p: Pagina }) {
  const plantillas = useLiveQuery(() => db.paginas.where('[espacioId+esPlantilla]').equals([p.espacioId, 1]).toArray(), [p.espacioId]) ?? [];
  const vivas = plantillas.filter((t) => !t.enPapeleraEn);
  if (p.cuerpo.trim() || p.esPlantilla || !vivas.length || p.enPapeleraEn) return null;
  return (
    <div className="mb-2 flex flex-wrap items-center gap-1.5 text-sm text-text-muted">
      <FileStack className="size-4" /> Empezar con una plantilla:
      {vivas.map((t) => (
        <button key={t.id} onClick={() => actualizarPagina(p.id, { icono: p.icono ?? t.icono }).then(() => guardarCuerpo(p.id, aplicarVariables(t.cuerpo, p.titulo)))}
          className="rounded-sm border border-border px-2 py-0.5 hover:bg-surface-hover hover:text-text">
          {t.icono} {t.titulo}
        </button>
      ))}
    </div>
  );
}

function NavDiaria({ p }: { p: Pagina }) {
  const d = new Date(p.fechaDiaria + 'T00:00:00');
  const mover = async (dias: number) => {
    const n = new Date(d.getFullYear(), d.getMonth(), d.getDate() + dias);
    const q = await abrirDiaria(p.espacioId, fechaISO(n));
    ir({ s: 'pagina', esp: p.espacioId, id: q.id });
  };
  return (
    <div className="mb-2 flex items-center gap-1 text-sm text-text-muted">
      <IconButton label="Día anterior" onClick={() => mover(-1)}><ChevronLeft /></IconButton>
      <span className="capitalize">{d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
      <IconButton label="Día siguiente" onClick={() => mover(1)}><ChevronRight /></IconButton>
      {p.fechaDiaria !== fechaISO() && <Button size="sm" variant="ghost" onClick={async () => { const q = await abrirDiaria(p.espacioId); ir({ s: 'pagina', esp: p.espacioId, id: q.id }); }}>Hoy</Button>}
    </div>
  );
}

/** [[página#encabezado]]: cuando el editor está dibujado, ir al encabezado con ese texto y resaltarlo un momento. */
function useSaltoAEncabezado(id: string, ancla?: string) {
  useEffect(() => {
    let raf = 0;
    const saltar = (destino: string) => {
    cancelAnimationFrame(raf);
    const buscado = normalizar(destino);
    const t0 = performance.now();
    const intentar = () => {
      const hs = [...document.querySelectorAll<HTMLElement>('.editor-notas [data-content-type="heading"]')];
      const h = hs.find((x) => normalizar(x.textContent ?? '') === buscado) ?? hs.find((x) => normalizar(x.textContent ?? '').startsWith(buscado));
      if (h) {
        const bloque = (h.closest('[data-node-type="blockOuter"]') as HTMLElement | null) ?? h;
        bloque.scrollIntoView({ block: 'start', behavior: 'smooth' });
        bloque.classList.add('salto-resaltado');
        setTimeout(() => bloque.classList.remove('salto-resaltado'), 1800);
        return;
      }
      if (performance.now() - t0 < 4000) raf = requestAnimationFrame(intentar);
    };
    raf = requestAnimationFrame(intentar);
    };
    if (ancla) saltar(ancla);
    // volver a pulsar el mismo enlace no cambia la dirección: llega como evento
    const otraVez = (e: Event) => saltar((e as CustomEvent<string>).detail);
    addEventListener('telar:saltar', otraVez);
    return () => { cancelAnimationFrame(raf); removeEventListener('telar:saltar', otraVez); };
  }, [id, ancla]);
}

export default function PageScreen({ esp, id, ancla }: { esp: string; id: string; ancla?: string }) {
  const p = useLiveQuery(() => db.paginas.get(id).then((x) => x ?? null), [id]);
  const todas = useLiveQuery(() => db.paginas.where('espacioId').equals(esp).toArray(), [esp]) ?? [];
  const { alternarPanel, panelAbierto } = useEstado();
  const padre = useLiveQuery(() => (p?.padreId ? db.paginas.get(p.padreId) : undefined), [p?.padreId]);
  const toast = useToast();
  const [compartir, setCompartir] = useState(false);

  useEffect(() => { if (p) { actualizarPagina(p.id, { vistaEn: Date.now() }); document.title = `${p.titulo || 'Sin título'} · Telar`; } }, [p?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useSaltoAEncabezado(id, ancla);
  useEffect(() => { if (p && p.espacioId === esp && !p.enPapeleraEn) usePestanas.getState().seguir(esp, p.id); }, [p?.id, esp]); // eslint-disable-line react-hooks/exhaustive-deps

  if (p === undefined) return <Shell esp={esp}><div className="mx-auto max-w-(--layout-content) px-5 pt-16 md:px-24"><div className="h-12 w-2/3 animate-pulse rounded-md bg-surface" /><div className="mt-6 space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-4 animate-pulse rounded-xs bg-surface" />)}</div></div></Shell>;
  if (p === null || p.espacioId !== esp) {
    return (
      <Shell esp={esp}>
        <EmptyState icon={<X />} title="Esta página no existe" text="Puede que la borraras del todo o que el enlace venga de otro espacio." action={<Button onClick={() => ir({ s: 'inicio', esp })}>Volver al inicio</Button>} />
      </Shell>
    );
  }

  const descargar = () => {
    const b = new Blob([archivoDe(p)], { type: 'text/markdown' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${nombreArchivo(p.titulo)}.md`; a.click(); URL.revokeObjectURL(a.href);
  };

  const header = (
    <>
      <Migas p={p} todas={todas} />
      <span className="flex-1" />
      <span className="hidden whitespace-nowrap text-xs text-text-muted md:inline" title={new Date(p.actualizadoEn).toLocaleString('es-ES')}>Editado {haceCuanto(p.actualizadoEn)}</span>
      <Button size="sm" variant="ghost" icon={<Share2 className="size-4" />} onClick={() => setCompartir(true)} className="hidden sm:inline-flex">Compartir</Button>
      <Tooltip content={p.favorita ? 'Quitar de favoritos' : 'Añadir a favoritos'}>
        <IconButton label={p.favorita ? 'Quitar de favoritos' : 'Añadir a favoritos'} active={!!p.favorita} onClick={() => actualizarPagina(p.id, { favorita: p.favorita ? 0 : 1 })}>
          <Star className={p.favorita ? 'fill-current text-warning' : ''} />
        </IconButton>
      </Tooltip>
      <Tooltip content="Enlaces, índice y etiquetas">
        <IconButton label="Panel de enlaces" active={panelAbierto} onClick={alternarPanel}><PanelRight /></IconButton>
      </Tooltip>
      <Menu align="end" trigger={<IconButton label="Más acciones de la página"><MoreHorizontal /></IconButton>} items={[
        { label: 'Copiar enlace interno', icon: <Link2 />, onSelect: () => { navigator.clipboard?.writeText(`[[${p.titulo}]]`); toast({ kind: 'success', text: 'Copiado [[enlace]]' }); } },
        { label: 'Duplicar', icon: <Copy />, onSelect: async () => { const c = await duplicarPagina(p.id); if (c) ir({ s: 'pagina', esp, id: c.id }); } },
        { label: 'Nueva subpágina', icon: <Plus />, onSelect: async () => { const c = await crearPagina({ espacioId: esp, padreId: p.id }); ir({ s: 'pagina', esp, id: c.id }); } },
        { label: 'Descargar como .md', icon: <Download />, onSelect: descargar },
        { label: 'Compartir…', icon: <Share2 />, onSelect: () => setCompartir(true) },
        { separator: true },
        { label: 'Mover a la papelera', icon: <Trash2 />, danger: true, onSelect: async () => { await aPapelera(p.id); toast({ kind: 'success', text: 'Movida a la papelera', action: { label: 'Deshacer', run: () => restaurar(p.id) } }); ir({ s: 'inicio', esp }); } },
      ]} />
    </>
  );

  return (
    <Shell esp={esp} header={header} panel={<PanelPagina p={p} />}>
      {p.enPapeleraEn && (
        <div role="alert" className="flex flex-wrap items-center justify-center gap-3 bg-danger px-4 py-2 text-sm text-on-accent">
          Esta página está en la papelera.
          <Button size="sm" onClick={() => restaurar(p.id)} icon={<RotateCcw className="size-3.5" />}>Restaurar</Button>
          <Button size="sm" variant="ghost" className="text-on-accent hover:bg-transparent hover:underline" onClick={async () => { if (confirm('¿Borrar del todo? No se puede deshacer.')) { await borrarDefinitivo(p.id); ir({ s: 'papelera', esp }); } }}>Borrar del todo</Button>
        </div>
      )}
      <Portada p={p} />
      <article className={`mx-auto px-5 pb-40 md:px-12 ${p.portada ? 'pt-4' : 'pt-8 lg:pt-16'} ${p.base ? 'max-w-(--layout-content-wide)' : 'max-w-(--layout-content) lg:px-0'}`}>
        <div className="group/head mb-1 flex items-center gap-2">
          <Popover trigger={
            p.icono
              ? <button className="text-5xl leading-none" aria-label="Cambiar icono">{p.icono}</button>
              : <Button size="sm" variant="ghost" icon={<Smile className="size-4" />} className="opacity-0 group-hover/head:opacity-100 focus:opacity-100">Añadir icono</Button>
          }>
            <div className="grid w-72 grid-cols-8 gap-1" role="listbox" aria-label="Iconos">
              {EMOJIS.map((em) => <button key={em} role="option" aria-selected={p.icono === em} className="flex size-8 items-center justify-center rounded-sm text-xl hover:bg-surface-hover" onClick={() => actualizarPagina(p.id, { icono: em })}>{em}</button>)}
            </div>
            {p.icono && <Button size="sm" variant="ghost" className="mt-2 w-full" onClick={() => actualizarPagina(p.id, { icono: undefined })}>Quitar icono</Button>}
          </Popover>
          {!p.portada && !p.enPapeleraEn && <AnadirPortada p={p} />}
        </div>
        {p.esPlantilla === 1 && <p className="mb-2 text-sm text-text-muted">Plantilla · variables: <code className="rounded-xs bg-surface px-1">{'{{fecha}}'}</code> <code className="rounded-xs bg-surface px-1">{'{{hora}}'}</code> <code className="rounded-xs bg-surface px-1">{'{{titulo}}'}</code></p>}
        {p.fechaDiaria && <NavDiaria p={p} />}
        <Titulo p={p} />
        {p.base ? (
          <div className="mt-4">
            <Suspense fallback={<div className="h-40 animate-pulse rounded-md bg-surface" />}><BaseView baseId={p.id} /></Suspense>
          </div>
        ) : (
          <>
            {padre?.base ? <RegistroProps base={padre} p={p} /> : <Propiedades p={p} />}
            <SugerirPlantilla p={p} />
            <div className="-mx-[54px]">
              <Suspense fallback={<div className="mx-[54px] h-6 animate-pulse rounded-xs bg-surface" />}>
                <Editor key={p.id} pagina={p} editable={!p.enPapeleraEn} onCambio={(md) => guardarCuerpo(p.id, md)} />
              </Suspense>
            </div>
          </>
        )}
      </article>
      <Compartir p={p} open={compartir} onOpenChange={setCompartir} />
    </Shell>
  );
}
