// S03 Árbol de páginas: anidar y reordenar arrastrando, menú contextual, renombrar en línea y teclado.
import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { ExternalLink, ChevronRight, Copy, FilePlus2, FileText, MoreHorizontal, Pencil, Plus, Star, StarOff, Trash2, CornerUpLeft, Table2, FolderInput, ArrowUp, ArrowDown, GripVertical, Home } from 'lucide-react';
import { CommandPalette, type CommandItem } from '../ui/lists';
import { pidePestanaNueva, usePestanas } from '../lib/pestanas';
import { cn } from '../ui/cn';
import { IconButton } from '../ui/base';
import { ContextMenu, Menu, useToast, type MenuItem } from '../ui/overlays';
import type { ID, Pagina } from '../data/db';
import { actualizarPagina, aPapelera, crearPagina, duplicarPagina, moverPagina, renombrarPagina, restaurar } from '../data/repo';
import { crearBase } from '../data/bases';
import { ir } from '../lib/router';

const leerAbiertos = (esp: ID): Set<ID> => {
  try { return new Set(JSON.parse(localStorage.getItem(`abiertos:${esp}`) ?? '[]')); } catch { return new Set(); }
};

type Zona = 'antes' | 'dentro' | 'despues';

export function Tree({ espacioId, paginas, actualId, onNavegar }: { espacioId: ID; paginas: Pagina[]; actualId?: ID; onNavegar?: () => void }) {
  const [abiertos, setAbiertos] = useState<Set<ID>>(() => leerAbiertos(espacioId));
  const [renombrando, setRenombrando] = useState<ID | null>(null);
  const [arrastrando, setArrastrando] = useState<ID | null>(null);
  const [destino, setDestino] = useState<{ id: ID; zona: Zona } | null>(null);
  const [moviendo, setMoviendo] = useState<Pagina | null>(null);
  const toast = useToast();
  const lista = useRef<HTMLUListElement>(null);

  useEffect(() => { try { localStorage.setItem(`abiertos:${espacioId}`, JSON.stringify([...abiertos])); } catch { /* */ } }, [abiertos, espacioId]);

  // al abrir una página, desplegar sus antepasados
  useEffect(() => {
    if (!actualId) return;
    const porId = new Map(paginas.map((p) => [p.id, p]));
    let cur = porId.get(actualId)?.padreId;
    const add: ID[] = [];
    while (cur) { add.push(cur); cur = porId.get(cur)?.padreId ?? null; }
    if (add.some((a) => !abiertos.has(a))) setAbiertos((s) => new Set([...s, ...add]));
  }, [actualId, paginas]); // eslint-disable-line react-hooks/exhaustive-deps

  // F1/F2: índice padre → hijos, calculado una vez por cambio (antes era O(n²) en cada nodo)
  const porPadre = useMemo(() => {
    const ids = new Set(paginas.map((p) => p.id));
    const m = new Map<ID | null, Pagina[]>();
    for (const p of paginas) {
      const k = p.padreId && ids.has(p.padreId) ? p.padreId : null; // huérfanas a la raíz
      const l = m.get(k); if (l) l.push(p); else m.set(k, [p]);
    }
    for (const l of m.values()) l.sort((a, b) => a.orden - b.orden);
    return m;
  }, [paginas]);
  const hijos = (padre: ID | null): Pagina[] => porPadre.get(padre) ?? [];
  const alternar = (id: ID) => setAbiertos((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const abrir = (id: ID) => { ir({ s: 'pagina', esp: espacioId, id }); onNavegar?.(); };

  const nueva = async (padreId: ID | null) => {
    const p = await crearPagina({ espacioId, padreId });
    if (padreId) setAbiertos((s) => new Set([...s, padreId]));
    abrir(p.id);
  };

  const borrar = async (p: Pagina) => {
    const n = await aPapelera(p.id);
    toast({ kind: 'success', text: n > 1 ? `«${p.titulo || 'Sin título'}» y ${n - 1} subpágina(s) a la papelera` : `«${p.titulo || 'Sin título'}» a la papelera`, action: { label: 'Deshacer', run: () => restaurar(p.id) } });
    if (actualId === p.id) ir({ s: 'inicio', esp: espacioId });
  };

  const posicion = (p: Pagina) => hijos(p.padreId).findIndex((h) => h.id === p.id);
  /** Subir o bajar una posición entre sus hermanas (teclado: Alt+↑ / Alt+↓). */
  const desplazar = async (p: Pagina, d: -1 | 1) => {
    const i = posicion(p) + d;
    if (i < 0 || i >= hijos(p.padreId).length) return;
    await moverPagina(p.id, p.padreId, i);
    requestAnimationFrame(() => lista.current?.querySelector<HTMLElement>(`[data-id="${p.id}"]`)?.focus());
  };

  const menu = (p: Pagina): MenuItem[] => [
    { label: 'Abrir en pestaña nueva', icon: <ExternalLink />, shortcut: 'Ctrl clic', onSelect: () => usePestanas.getState().abrirEnNueva(espacioId, p.id) },
    { label: 'Nueva subpágina', icon: <FilePlus2 />, onSelect: () => nueva(p.id) },
    { label: 'Nueva base de datos dentro', icon: <Table2 />, onSelect: async () => { const b = await crearBase(espacioId, p.id); setAbiertos((s) => new Set([...s, p.id])); abrir(b.id); } },
    { label: 'Renombrar', icon: <Pencil />, shortcut: 'F2', onSelect: () => setRenombrando(p.id) },
    { label: 'Duplicar', icon: <Copy />, onSelect: async () => { const c = await duplicarPagina(p.id); if (c) abrir(c.id); } },
    { label: p.favorita ? 'Quitar de favoritos' : 'Añadir a favoritos', icon: p.favorita ? <StarOff /> : <Star />, onSelect: () => actualizarPagina(p.id, { favorita: p.favorita ? 0 : 1 }) },
    { label: 'Mover a…', icon: <FolderInput />, onSelect: () => setMoviendo(p) },
    { label: 'Subir', icon: <ArrowUp />, shortcut: 'Alt ↑', disabled: posicion(p) === 0, onSelect: () => desplazar(p, -1) },
    { label: 'Bajar', icon: <ArrowDown />, shortcut: 'Alt ↓', disabled: posicion(p) === hijos(p.padreId).length - 1, onSelect: () => desplazar(p, 1) },
    ...(p.padreId ? [{ label: 'Sacar a la raíz', icon: <CornerUpLeft />, onSelect: () => moverPagina(p.id, null, 9999) }] : []),
    { separator: true },
    { label: 'Mover a la papelera', icon: <Trash2 />, danger: true, shortcut: 'Supr', onSelect: () => borrar(p) },
  ];

  /* ---------- arrastrar y soltar ---------- */
  const zonaDe = (e: DragEvent, el: HTMLElement): Zona => {
    const r = el.getBoundingClientRect();
    const y = (e.clientY - r.top) / r.height;
    return y < 0.25 ? 'antes' : y > 0.75 ? 'despues' : 'dentro';
  };
  const soltar = async (sobre: Pagina, zona: Zona) => {
    const id = arrastrando;
    setArrastrando(null); setDestino(null);
    if (!id || id === sobre.id) return;
    let ok: boolean;
    if (zona === 'dentro') {
      ok = await moverPagina(id, sobre.id, 9999);
      if (ok) setAbiertos((s) => new Set([...s, sobre.id]));
    } else {
      const hermanas = hijos(sobre.padreId).filter((h) => h.id !== id);
      const i = hermanas.findIndex((h) => h.id === sobre.id) + (zona === 'despues' ? 1 : 0);
      ok = await moverPagina(id, sobre.padreId, i);
    }
    if (!ok) toast({ kind: 'error', text: 'No se puede meter una página dentro de sí misma' });
  };

  /* ---------- teclado (patrón treeview) ---------- */
  const onKey = (e: KeyboardEvent, p: Pagina, visibles: Pagina[]) => {
    const i = visibles.findIndex((v) => v.id === p.id);
    const foco = (id?: ID) => id && lista.current?.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus();
    const tieneHijos = hijos(p.id).length > 0;
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); desplazar(p, e.key === 'ArrowUp' ? -1 : 1); return; }
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); foco(visibles[i + 1]?.id); break;
      case 'ArrowUp': e.preventDefault(); foco(visibles[i - 1]?.id); break;
      case 'ArrowRight': e.preventDefault(); if (tieneHijos && !abiertos.has(p.id)) alternar(p.id); else foco(hijos(p.id)[0]?.id); break;
      case 'ArrowLeft': e.preventDefault(); if (abiertos.has(p.id) && tieneHijos) alternar(p.id); else foco(p.padreId ?? undefined); break;
      case 'Enter': e.preventDefault(); abrir(p.id); break;
      case 'F2': e.preventDefault(); setRenombrando(p.id); break;
      case 'Delete': e.preventDefault(); borrar(p); break;
    }
  };

  const visibles: Pagina[] = [];
  const recoger = (padre: ID | null) => { for (const p of hijos(padre)) { visibles.push(p); if (abiertos.has(p.id)) recoger(p.id); } };
  recoger(null);

  const item = (p: Pagina, depth: number) => {
    const ks = p.base ? [] : hijos(p.id);
    const open = abiertos.has(p.id);
    const sel = p.id === actualId;
    const d = destino?.id === p.id ? destino.zona : null;
    return (
      <li key={p.id} role="treeitem" aria-expanded={ks.length ? open : undefined} aria-selected={sel} aria-level={depth + 1} className="relative">
        <ContextMenu items={menu(p)}>
          <div
            data-id={p.id}
            tabIndex={sel || (!actualId && visibles[0]?.id === p.id) ? 0 : -1}
            draggable={renombrando !== p.id}
            onDragStart={(e) => { setArrastrando(p.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', p.titulo); }}
            onDragEnd={() => { setArrastrando(null); setDestino(null); }}
            onDragOver={(e) => { if (!arrastrando || arrastrando === p.id) return; e.preventDefault(); const z = zonaDe(e, e.currentTarget); if (d !== z) setDestino({ id: p.id, zona: z }); }}
            onDragLeave={() => setDestino((x) => (x?.id === p.id ? null : x))}
            onDrop={(e) => { e.preventDefault(); soltar(p, zonaDe(e, e.currentTarget)); }}
            onClick={(e) => (pidePestanaNueva(e) ? usePestanas.getState().abrirEnNueva(espacioId, p.id) : abrir(p.id))}
            onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); usePestanas.getState().abrirEnNueva(espacioId, p.id); } }}
            onKeyDown={(e) => renombrando !== p.id && onKey(e, p, visibles)}
            className={cn(
              'group relative flex h-7 cursor-pointer items-center gap-1 rounded-sm pr-1 text-sm text-text-muted outline-offset-[-2px] hover:bg-surface-hover',
              sel && 'bg-surface-active font-medium text-text',
              arrastrando === p.id && 'opacity-40',
              d === 'dentro' && 'bg-accent-soft outline-2 outline-accent',
            )}
            style={{ paddingLeft: 4 + depth * 16 }}
          >
            {d === 'antes' && <span className="pointer-events-none absolute inset-x-1 -top-px h-0.5 rounded-pill bg-accent" />}
            {d === 'despues' && <span className="pointer-events-none absolute inset-x-1 -bottom-px h-0.5 rounded-pill bg-accent" />}
            {/* asa para arrastrar con el dedo (solo en pantallas táctiles) */}
            <span
              aria-hidden
              data-asa
              className="hidden size-6 shrink-0 touch-none items-center justify-center text-text-muted pointer-coarse:flex"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => { e.stopPropagation(); e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setArrastrando(p.id); }}
              onPointerMove={(e) => {
                if (arrastrando !== p.id) return;
                const el = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest<HTMLElement>('[data-id]');
                const id = el?.dataset.id;
                if (!el || !id || id === p.id) { setDestino(null); return; }
                const r = el.getBoundingClientRect(); const y = (e.clientY - r.top) / r.height;
                setDestino({ id, zona: y < 0.25 ? 'antes' : y > 0.75 ? 'despues' : 'dentro' });
              }}
              onPointerUp={() => { const d0 = destino; const sobre = d0 && paginas.find((x) => x.id === d0.id); if (sobre && d0) soltar(sobre, d0.zona); else { setArrastrando(null); setDestino(null); } }}
              onPointerCancel={() => { setArrastrando(null); setDestino(null); }}
            >
              <GripVertical className="size-4" />
            </span>
            <button
              tabIndex={-1}
              aria-label={open ? 'Plegar' : 'Desplegar'}
              onClick={(e) => { e.stopPropagation(); if (ks.length) alternar(p.id); }}
              className="flex size-5 shrink-0 items-center justify-center rounded-xs hover:bg-surface-active"
            >
              {ks.length ? <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} /> : <span className="size-1 rounded-pill bg-border-input" />}
            </button>
            <span className="w-5 shrink-0 text-center leading-none">{p.icono ?? <FileText className="inline size-4" />}</span>
            {renombrando === p.id ? (
              <input
                autoFocus
                defaultValue={p.titulo}
                aria-label="Nuevo título"
                onClick={(e) => e.stopPropagation()}
                onBlur={async (e) => { setRenombrando(null); const n = await renombrarPagina(p.id, e.target.value); if (n) toast({ kind: 'info', text: `Enlaces actualizados en ${n} página(s)` }); }}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setRenombrando(null); e.stopPropagation(); }}
                className="h-6 min-w-0 flex-1 rounded-xs border border-accent bg-bg px-1 text-sm text-text outline-none"
              />
            ) : (
              <span className={cn('min-w-0 flex-1 truncate', !p.titulo && 'italic')}>{p.titulo || 'Sin título'}</span>
            )}
            <span className="hidden items-center group-hover:flex group-focus-within:flex" onClick={(e) => e.stopPropagation()}>
              <Menu trigger={<IconButton size="sm" label={`Acciones de ${p.titulo || 'Sin título'}`}><MoreHorizontal /></IconButton>} items={menu(p)} />
              <IconButton size="sm" label="Añadir subpágina" onClick={() => nueva(p.id)}><Plus /></IconButton>
            </span>
          </div>
        </ContextMenu>
        {ks.length > 0 && open && (
          <ul role="group">{ks.map((k) => item(k, depth + 1))}</ul>
        )}
      </li>
    );
  };

  const raiz = hijos(null);
  const excluir = new Set<ID>();
  if (moviendo) { excluir.add(moviendo.id); let cambio = true; while (cambio) { cambio = false; for (const x of paginas) if (x.padreId && excluir.has(x.padreId) && !excluir.has(x.id)) { excluir.add(x.id); cambio = true; } } }
  const rutaDe = (x: Pagina) => { const partes: string[] = []; let c = x.padreId ? paginas.find((y) => y.id === x.padreId) : undefined; while (c) { partes.unshift(c.titulo || 'Sin título'); c = c.padreId ? paginas.find((y) => y.id === c!.padreId) : undefined; } return partes.join(' / '); };
  const destinos: CommandItem[] = moviendo ? [
    ...(moviendo.padreId ? [{ id: '__raiz', label: 'Raíz del espacio', icon: <Home /> }] : []),
    ...paginas.filter((x) => !excluir.has(x.id) && x.id !== moviendo.padreId && !x.base).map((x) => ({ id: x.id, label: x.titulo || 'Sin título', hint: rutaDe(x) || undefined, icon: x.icono ? <span>{x.icono}</span> : <FileText /> })),
  ] : [];
  return (
    <div>
      <CommandPalette open={!!moviendo} onOpenChange={(o) => !o && setMoviendo(null)} items={destinos} placeholder={moviendo ? `Mover «${moviendo.titulo || 'Sin título'}» a…` : ''}
        onSelect={async (it) => {
          if (!moviendo) return;
          const dest = it.id === '__raiz' ? null : it.id;
          await moverPagina(moviendo.id, dest, 9999);
          if (dest) setAbiertos((s) => new Set([...s, dest]));
          toast({ kind: 'success', text: `Movida a ${it.id === '__raiz' ? 'la raíz' : `«${it.label}»`}` });
        }} />
      {raiz.length === 0 ? (
        <button onClick={() => nueva(null)} className="w-full rounded-sm px-2 py-3 text-left text-sm text-text-muted hover:bg-surface-hover">
          Todavía está en blanco. <span className="text-accent">Crea la primera página</span>
        </button>
      ) : (
        <ul ref={lista} role="tree" aria-label="Páginas" onDragOver={(e) => arrastrando && e.preventDefault()}>
          {raiz.map((p) => item(p, 0))}
        </ul>
      )}
    </div>
  );
}
