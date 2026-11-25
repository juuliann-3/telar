// S07 Panel derecho: backlinks, menciones sin enlazar, índice y etiquetas de la página.
import { useCallback, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { GrafoCanvas } from '../ui/GrafoCanvas';
import { construirGrafo, type Nodo } from '../data/grafo';
import { href as hrefR, ir } from '../lib/router';
import { resolverEnlace } from '../data/repo';
import * as Tabs from '@radix-ui/react-tabs';
import { Link2, X } from 'lucide-react';
import type { Pagina } from '../data/db';
import { db } from '../data/db';
import { backlinks, enlazarMencion, menciones } from '../data/repo';
import { extraerEtiquetas, quitarCodigo } from '../data/text';
import { Button, IconButton, Pill } from '../ui/base';
import { useEstado } from '../lib/estado';
import { href } from '../lib/router';

function Lista({ items, vacio, accion }: { items: { pagina: Pagina; fragmento: string }[]; vacio: string; accion?: (p: Pagina) => void }) {
  if (!items.length) return <p className="px-1 py-2 text-sm text-text-muted">{vacio}</p>;
  return (
    <ul className="flex flex-col gap-1">
      {items.map(({ pagina, fragmento }) => (
        <li key={pagina.id} className="group rounded-md border border-border p-2 hover:bg-surface">
          <div className="flex items-center gap-1">
            <a href={href({ s: 'pagina', esp: pagina.espacioId, id: pagina.id })} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">
              {pagina.icono} {pagina.titulo || 'Sin título'}
            </a>
            {accion && <Button size="sm" variant="ghost" onClick={() => accion(pagina)} icon={<Link2 className="size-3.5" />}>Enlazar</Button>}
          </div>
          {fragmento && <p className="mt-1 line-clamp-3 text-xs text-text-muted">{fragmento}</p>}
        </li>
      ))}
    </ul>
  );
}

export function PanelPagina({ p }: { p: Pagina }) {
  const alternar = useEstado((s) => s.alternarPanel);
  const bl = useLiveQuery(() => backlinks(p), [p.id, p.tituloNorm, p.actualizadoEn]);
  const ment = useLiveQuery(async () => { await db.enlaces.count(); return menciones(p); }, [p.id, p.titulo]);
  const encabezados = [...quitarCodigo(p.cuerpo).matchAll(/^(#{1,3})\s+(.+)$/gm)].map((m) => ({ n: m[1].length, t: m[2].replace(/[*_`[\]]/g, '') }));
  const tags = [...new Set([...extraerEtiquetas(p.cuerpo), ...((p.propiedades.tags as string[]) ?? [])])];

  const irA = (texto: string) => {
    const el = [...document.querySelectorAll<HTMLElement>('.editor-notas [data-content-type="heading"]')].find((h) => h.textContent?.trim() === texto.trim());
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <Tabs.Root defaultValue="enlaces" className="flex h-full flex-col">
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-border px-2">
        <Tabs.List aria-label="Información de la página" className="flex flex-1 gap-0.5">
          {[['enlaces', 'Enlaces'], ['grafo', 'Grafo'], ['indice', 'Índice'], ['etiquetas', 'Etiquetas']].map(([v, l]) => (
            <Tabs.Trigger key={v} value={v} className="h-7 rounded-sm px-2 text-sm text-text-muted hover:bg-surface-hover data-[state=active]:bg-surface-active data-[state=active]:text-text">{l}</Tabs.Trigger>
          ))}
        </Tabs.List>
        <IconButton label="Cerrar panel" onClick={alternar}><X /></IconButton>
      </div>
      <Tabs.Content value="enlaces" className="flex-1 overflow-y-auto p-3">
        <h3 className="mb-2 text-xs font-medium text-text-muted">Enlazan aquí {bl ? `(${bl.length})` : ''}</h3>
        {bl ? <Lista items={bl} vacio="Ninguna página enlaza a esta todavía." /> : <div className="h-12 animate-pulse rounded-md bg-surface" />}
        <h3 className="mb-2 mt-5 text-xs font-medium text-text-muted">Menciones sin enlazar {ment ? `(${ment.length})` : ''}</h3>
        {ment ? <Lista items={ment} vacio={p.titulo.length < 3 ? 'El título es demasiado corto para buscar menciones.' : 'Nadie la nombra sin enlazarla.'} accion={(o) => enlazarMencion(o.id, p.titulo)} /> : <div className="h-12 animate-pulse rounded-md bg-surface" />}
      </Tabs.Content>
      <Tabs.Content value="grafo" className="flex flex-1 flex-col p-3">
        <GrafoLocal p={p} />
      </Tabs.Content>
      <Tabs.Content value="indice" className="flex-1 overflow-y-auto p-3">
        {encabezados.length ? (
          <ul className="flex flex-col">
            {encabezados.map((h, i) => (
              <li key={i}><button onClick={() => irA(h.t)} className="w-full truncate rounded-sm py-1 text-left text-sm text-text-muted hover:bg-surface-hover hover:text-text" style={{ paddingLeft: 4 + (h.n - 1) * 12 }}>{h.t}</button></li>
            ))}
          </ul>
        ) : <p className="text-sm text-text-muted">Sin encabezados. Usa <code className="rounded-xs bg-surface px-1">/encabezado</code> para crear secciones.</p>}
      </Tabs.Content>
      <Tabs.Content value="etiquetas" className="flex-1 overflow-y-auto p-3">
        {tags.length ? <div className="flex flex-wrap gap-1.5">{tags.map((t) => <a key={t} href={href({ s: 'etiquetas', esp: p.espacioId, tag: t })}><Pill color="purple" shape="pill">#{t}</Pill></a>)}</div>
          : <p className="text-sm text-text-muted">Escribe <code className="rounded-xs bg-surface px-1">#algo</code> en el texto para etiquetar la página.</p>}
      </Tabs.Content>
    </Tabs.Root>
  );
}

function GrafoLocal({ p }: { p: Pagina }) {
  const [prof, setProf] = useState(1);
  const paginas = useLiveQuery(() => db.paginas.where('espacioId').equals(p.espacioId).toArray(), [p.espacioId]);
  const enlaces = useLiveQuery(() => db.enlaces.where('espacioId').equals(p.espacioId).toArray(), [p.espacioId]);
  const g = useMemo(() => (paginas && enlaces ? construirGrafo(paginas, enlaces, { centro: p.id, profundidad: prof, fantasmas: true, diarias: true }) : null), [paginas, enlaces, p.id, prof]);
  const abrir = useCallback(async (n: Nodo) => {
    if (n.id === p.id) return;
    const id = n.tipo === 'fantasma' ? (await resolverEnlace(p.espacioId, n.titulo)).id : n.id;
    ir({ s: 'pagina', esp: p.espacioId, id });
  }, [p.id, p.espacioId]);
  if (!g) return <div className="h-64 animate-pulse rounded-md bg-surface" />;
  return (
    <div className="flex flex-1 flex-col gap-2">
      <div role="radiogroup" aria-label="Distancia" className="flex items-center gap-1 text-xs text-text-muted">
        Distancia:
        {[1, 2].map((n) => <button key={n} role="radio" aria-checked={prof === n} onClick={() => setProf(n)} className={`h-6 rounded-sm px-2 ${prof === n ? 'bg-surface-active text-text' : 'hover:bg-surface-hover'}`}>{n} salto{n > 1 ? 's' : ''}</button>)}
        <a href={hrefR({ s: 'grafo', esp: p.espacioId })} className="ml-auto underline">Grafo completo</a>
      </div>
      {g.nodos.length <= 1
        ? <p className="text-sm text-text-muted">Esta página aún no tiene enlaces.</p>
        : <GrafoCanvas className="h-72 rounded-md border border-border" nodos={g.nodos} aristas={g.aristas} actualId={p.id} onAbrir={abrir} etiquetas="siempre"
            descripcion={`Grafo local de «${p.titulo || 'Sin título'}»: ${g.nodos.length - 1} páginas conectadas. La pestaña Enlaces las lista.`} />}
    </div>
  );
}
