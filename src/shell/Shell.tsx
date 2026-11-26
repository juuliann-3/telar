// S02 Shell: barra lateral (S03), cabecera, contenido y panel derecho (S07).
import { useEffect, type ReactNode } from 'react';
import { cancelarReposo, enReposo } from '../lib/reposo';
import { BarraPestanas } from './BarraPestanas';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CalendarDays, ChevronsUpDown, FileStack, Hash, LayoutGrid, Network, PanelLeft, Plus, Search, Settings, Star, Sun, Trash2, Clock,
} from 'lucide-react';
import { db, type Espacio, type ID, type Pagina } from '../data/db';
import { abrirDiaria, crearPagina, purgarPapelera, recordarEspacio } from '../data/repo';
import { busqueda } from '../data/search';
import { cn } from '../ui/cn';
import { IconButton, Kbd, Tooltip } from '../ui/base';
import { Menu } from '../ui/overlays';
import { actual, bufferTitulo, useEstado } from '../lib/estado';
import { href, ir, useRuta } from '../lib/router';
import { Tree } from './Tree';
import { Buscador, Comandos } from './Palettes';
import { SyncIndicator } from './SyncIndicator';

function NavLink({ to, icon, label, activo, kbd, onClick }: { to?: string; icon: ReactNode; label: string; activo?: boolean; kbd?: string; onClick?: () => void }) {
  const cls = cn('flex h-7 w-full items-center gap-2 rounded-sm px-2 text-sm text-text-muted hover:bg-surface-hover hover:text-text [&_svg]:size-4', activo && 'bg-surface-active font-medium text-text');
  const inner = <>{icon}<span className="flex-1 truncate text-left">{label}</span>{kbd && <span className="hidden text-xs text-text-muted lg:inline">{kbd}</span>}</>;
  return to ? <a href={to} onClick={onClick} className={cls} aria-current={activo ? 'page' : undefined}>{inner}</a> : <button onClick={onClick} className={cls}>{inner}</button>;
}

export function useEspacio(esp: ID) {
  const espacio = useLiveQuery(() => db.espacios.get(esp).then((e) => e ?? null), [esp]);
  const paginas = useLiveQuery(() => db.paginas.where('espacioId').equals(esp).toArray(), [esp]);
  return { espacio, paginas };
}

export default function Shell({ esp, children, header, panel }: { esp: ID; children: ReactNode; header?: ReactNode; panel?: ReactNode }) {
  const ruta = useRuta();
  const { espacio, paginas } = useEspacio(esp);
  const espacios = useLiveQuery(() => db.espacios.toArray(), []);
  const { barraAbierta, alternarBarra, panelAbierto, setBuscador, setComandos } = useEstado();
  actual.espacioId = esp;

  // al entrar en un espacio: índice de búsqueda y limpieza de la papelera (>30 días)
  useEffect(() => { recordarEspacio(esp); }, [esp]);
  const uso = useLiveQuery(async () => ({
    enlaces: (await db.enlaces.where('espacioId').equals(esp).limit(1).count()) > 0,
    etiquetas: (await db.etiquetas.where('espacioId').equals(esp).limit(1).count()) > 0,
    plantillas: (await db.paginas.where('[espacioId+esPlantilla]').equals([esp, 1]).filter((p) => !p.enPapeleraEn).limit(1).count()) > 0,
  }), [esp]);
  // F2: el índice de búsqueda y la limpieza de la papelera esperan a que la pantalla esté pintada y el hilo libre
  useEffect(() => {
    let vivo = true;
    const id = enReposo(async () => {
      if (!vivo) return;
      if (!busqueda.tiene(esp)) { const ps = await db.paginas.where('espacioId').equals(esp).toArray(); if (vivo) await busqueda.construirPorPartes(esp, ps); }
      if (vivo) purgarPapelera(esp);
    });
    return () => { vivo = false; cancelarReposo(id); };
  }, [esp]);

  // si la ventana se estrecha con la barra abierta, se cierra (pasa a ser un cajón)
  useEffect(() => {
    const f = () => { if (innerWidth < 900 && useEstado.getState().barraAbierta) useEstado.getState().alternarBarra(); };
    addEventListener('resize', f);
    return () => removeEventListener('resize', f);
  }, []);

  // atajos globales
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); setBuscador(true); }
      else if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); setBuscador(true); }
      else if (mod && e.key.toLowerCase() === 'p') { e.preventDefault(); setComandos(true); }
      else if (mod && e.key === '\\') { e.preventDefault(); alternarBarra(); }
      else if (e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); bufferTitulo.empezar(); crearPagina({ espacioId: esp }).then((p) => ir({ s: 'pagina', esp, id: p.id })); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [esp, setBuscador, setComandos, alternarBarra]);

  if (espacio === null) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-h3">Este espacio no existe</p>
        <p className="text-sm text-text-muted">Puede que lo borraras o que el enlace sea de otro dispositivo.</p>
        <a className="text-accent underline" href="#/">Ver mis espacios</a>
      </div>
    );
  }

  const vivas = (paginas ?? []).filter((p) => !p.enPapeleraEn);
  const idsBase = new Set(vivas.filter((p) => p.base).map((p) => p.id));
  // los registros de una base no se listan en el árbol (se ven dentro de la base)
  const arbol = vivas.filter((p) => !p.esPlantilla && !p.fechaDiaria && !(p.padreId && idsBase.has(p.padreId)));
  const favoritas = vivas.filter((p) => p.favorita);
  const actualId = ruta.s === 'pagina' ? ruta.id : undefined;
  const actualPag = vivas.find((p) => p.id === actualId);
  const enPapelera = (paginas ?? []).filter((p) => p.enPapeleraEn).length;
  const movil = typeof innerWidth === 'number' && innerWidth < 900;
  const cerrarSiMovil = () => { if (movil && barraAbierta) alternarBarra(); };

  const nueva = async () => { bufferTitulo.empezar(); const p = await crearPagina({ espacioId: esp }); ir({ s: 'pagina', esp, id: p.id }); cerrarSiMovil(); };
  const hoy = async () => { const p = await abrirDiaria(esp); ir({ s: 'pagina', esp, id: p.id }); cerrarSiMovil(); };

  const sidebar = (
    <nav aria-label="Barra lateral" className="flex h-full w-(--layout-sidebar) flex-col bg-surface">
      <div className="flex h-11 items-center gap-1 px-2">
        <Menu
          trigger={
            <button className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-sm px-2 text-left text-sm font-semibold hover:bg-surface-hover">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-xs bg-accent text-xs text-on-accent">{(espacio?.nombre ?? '·').slice(0, 1).toUpperCase()}</span>
              <span className="truncate">{espacio?.nombre ?? '…'}</span>
              <ChevronsUpDown className="ml-auto size-3.5 shrink-0 text-text-muted" />
            </button>
          }
          items={[
            ...(espacios ?? []).map((e: Espacio) => ({ label: e.nombre + (e.id === esp ? ' ✓' : ''), icon: <LayoutGrid />, onSelect: () => ir({ s: 'inicio', esp: e.id }) })),
            { separator: true },
            { label: 'Todos los espacios', icon: <LayoutGrid />, onSelect: () => ir({ s: 'espacios' }) },
            { label: 'Ajustes', icon: <Settings />, onSelect: () => ir({ s: 'ajustes', esp }) },
          ]}
        />
        <SyncIndicator esp={esp} />
        <Tooltip content={<>Plegar barra <Kbd>Ctrl \</Kbd></>}>
          <IconButton label="Plegar barra lateral" onClick={alternarBarra}><PanelLeft /></IconButton>
        </Tooltip>
      </div>
      <div className="flex flex-col gap-px px-2">
        <NavLink icon={<Search />} label="Buscar" kbd="Ctrl K" onClick={() => setBuscador(true)} />
        <NavLink icon={<Sun />} label="Hoy" onClick={hoy} activo={!!actualPag?.fechaDiaria} />
        <NavLink icon={<CalendarDays />} label="Calendario" to={href({ s: 'calendario', esp })} activo={ruta.s === 'calendario'} onClick={cerrarSiMovil} />
        {/* F5: lo avanzado aparece cuando hay algo que enseñar (o si ya estás ahí); siempre accesible desde la paleta */}
        {(uso?.enlaces || ruta.s === 'grafo') && <NavLink icon={<Network />} label="Grafo" to={href({ s: 'grafo', esp })} activo={ruta.s === 'grafo'} onClick={cerrarSiMovil} />}
        {(uso?.etiquetas || ruta.s === 'etiquetas') && <NavLink icon={<Hash />} label="Etiquetas" to={href({ s: 'etiquetas', esp })} activo={ruta.s === 'etiquetas'} onClick={cerrarSiMovil} />}
        {(uso?.plantillas || ruta.s === 'plantillas' || actualPag?.esPlantilla) && <NavLink icon={<FileStack />} label="Plantillas" to={href({ s: 'plantillas', esp })} activo={ruta.s === 'plantillas' || !!actualPag?.esPlantilla} onClick={cerrarSiMovil} />}
      </div>
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {favoritas.length > 0 && (
          <section aria-labelledby="fav-h" className="mb-3">
            <h2 id="fav-h" className="px-2 pb-1 text-xs font-medium text-text-muted">Favoritos</h2>
            {favoritas.map((p: Pagina) => (
              <NavLink key={p.id} to={href({ s: 'pagina', esp, id: p.id })} onClick={cerrarSiMovil} activo={p.id === actualId}
                icon={p.icono ? <span className="w-4 text-center leading-none">{p.icono}</span> : <Star />} label={p.titulo || 'Sin título'} />
            ))}
          </section>
        )}
        <section aria-labelledby="pag-h">
          <div className="group flex items-center pr-1">
            <h2 id="pag-h" className="flex-1 px-2 pb-1 text-xs font-medium text-text-muted">Páginas</h2>
            <IconButton size="sm" label="Nueva página (Alt+N)" onClick={nueva}><Plus /></IconButton>
          </div>
          {paginas ? <Tree espacioId={esp} paginas={arbol} actualId={actualId} onNavegar={cerrarSiMovil} /> : <div className="space-y-1 px-2">{[1, 2, 3].map((i) => <div key={i} className="h-5 animate-pulse rounded-xs bg-surface-active" />)}</div>}
        </section>
      </div>
      <div className="flex flex-col gap-px border-t border-border p-2">
        <NavLink icon={<Clock />} label="Recientes" to={href({ s: 'inicio', esp })} activo={ruta.s === 'inicio'} onClick={cerrarSiMovil} />
        <NavLink icon={<Trash2 />} label={`Papelera${enPapelera ? ` (${enPapelera})` : ''}`} to={href({ s: 'papelera', esp })} activo={ruta.s === 'papelera'} onClick={cerrarSiMovil} />
        <NavLink icon={<Settings />} label="Ajustes" to={href({ s: 'ajustes', esp })} activo={ruta.s === 'ajustes'} onClick={cerrarSiMovil} />
      </div>
      <button onClick={nueva} className="m-2 mt-0 flex h-8 items-center justify-center gap-2 rounded-md bg-accent text-sm font-medium text-on-accent hover:bg-accent-hover">
        <Plus className="size-4" /> Nueva página
      </button>
    </nav>
  );

  return (
    <div className="flex h-dvh overflow-hidden">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-md focus:bg-bg focus:p-2">Saltar al contenido</a>
      {/* escritorio: barra fija; móvil: cajón por encima */}
      {barraAbierta && (
        <>
          <div className="fixed inset-0 z-30 bg-overlay/30 md:hidden" onClick={alternarBarra} aria-hidden />
          <div className="fixed inset-y-0 left-0 z-40 shadow-modal md:static md:z-auto md:shadow-none md:border-r md:border-border">{sidebar}</div>
        </>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <BarraPestanas esp={esp} />
        <header className="flex h-11 shrink-0 items-center gap-1 px-2">
          {!barraAbierta && <IconButton label="Abrir barra lateral" onClick={alternarBarra}><PanelLeft /></IconButton>}
          <div className="flex min-w-0 flex-1 items-center gap-1">{header}</div>
        </header>
        <div className="flex min-h-0 flex-1">
          <main id="contenido" className="min-w-0 flex-1 overflow-y-auto" tabIndex={-1}>{children}</main>
          {panel && panelAbierto && (
            <aside aria-label="Panel de la página" className="fixed inset-y-0 right-0 z-30 w-[min(var(--layout-rightpanel),90vw)] overflow-y-auto border-l border-border bg-bg shadow-modal lg:static lg:shadow-none">
              {panel}
            </aside>
          )}
        </div>
      </div>
      <Buscador esp={esp} />
      <Comandos esp={esp} paginaActual={actualPag} />
    </div>
  );
}
