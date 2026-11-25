// S08 Vista de grafo global.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { List, Network, Search } from 'lucide-react';
import { db } from '../data/db';
import { construirGrafo, type Nodo } from '../data/grafo';
import { resolverEnlace } from '../data/repo';
import { Checkbox } from '../ui/base';
import { EmptyState } from '../ui/db';
import { GrafoCanvas } from '../ui/GrafoCanvas';
import { cn } from '../ui/cn';
import { href, ir } from '../lib/router';
import Shell from '../shell/Shell';

const leer = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };

export default function Grafo({ esp }: { esp: string }) {
  const paginas = useLiveQuery(() => db.paginas.where('espacioId').equals(esp).toArray(), [esp]);
  const enlaces = useLiveQuery(() => db.enlaces.where('espacioId').equals(esp).toArray(), [esp]);
  const [opc, setOpc] = useState(() => leer(`grafo:${esp}`, { diarias: true, huerfanas: true, fantasmas: false }));
  const [q, setQ] = useState('');
  const [lista, setLista] = useState(false);
  useEffect(() => { try { localStorage.setItem(`grafo:${esp}`, JSON.stringify(opc)); } catch { /* */ } }, [opc, esp]);
  useEffect(() => { document.title = 'Grafo · Telar'; }, []);

  const g = useMemo(() => (paginas && enlaces ? construirGrafo(paginas, enlaces, opc) : null), [paginas, enlaces, opc]);
  const abrir = useCallback(async (n: Nodo) => {
    if (n.tipo === 'fantasma') { const p = await resolverEnlace(esp, n.titulo); ir({ s: 'pagina', esp, id: p.id }); }
    else ir({ s: 'pagina', esp, id: n.id });
  }, [esp]);

  const header = (
    <span className="flex items-center gap-1.5 px-1.5 text-sm text-text-muted"><Network className="size-4" /> Grafo</span>
  );
  return (
    <Shell esp={esp} header={header}>
      <div className="flex h-full flex-col">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-4 py-2 text-sm">
          <label className="flex h-8 min-w-48 flex-1 items-center gap-2 rounded-md border border-border-input px-2 sm:max-w-72">
            <Search className="size-4 text-text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Resaltar páginas…" aria-label="Resaltar páginas por título" className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-text-muted focus-visible:outline-none" />
          </label>
          <Checkbox label="Notas diarias" checked={opc.diarias} onCheckedChange={(v) => setOpc({ ...opc, diarias: !!v })} />
          <Checkbox label="Páginas sin enlaces" checked={opc.huerfanas} onCheckedChange={(v) => setOpc({ ...opc, huerfanas: !!v })} />
          <Checkbox label="Enlaces a páginas que no existen" checked={opc.fantasmas} onCheckedChange={(v) => setOpc({ ...opc, fantasmas: !!v })} />
          <span className="flex-1" />
          {g && <span className="text-xs text-text-muted">{g.nodos.length} páginas · {g.aristas.length} enlaces</span>}
          <button aria-pressed={lista} onClick={() => setLista(!lista)} className={cn('flex h-8 items-center gap-1.5 rounded-md border border-border px-2', lista && 'bg-surface-active')}>
            <List className="size-4" /> Ver como lista
          </button>
        </div>
        {!g ? <div className="m-4 flex-1 animate-pulse rounded-md bg-surface" />
          : !g.nodos.length ? <EmptyState icon={<Network />} title="Nada que mostrar" text="Enlaza páginas con [[ ]] y aparecerán aquí, unidas por sus enlaces." />
          : lista ? (
            <ul className="mx-auto w-full max-w-(--layout-content) flex-1 overflow-y-auto px-5 py-4" aria-label="Páginas y sus enlaces">
              {[...g.nodos].sort((a, b) => b.grado - a.grado || a.titulo.localeCompare(b.titulo, 'es')).map((n) => {
                const vec = g.aristas.filter((a) => a.a === n.id || a.b === n.id).map((a) => g.nodos.find((x) => x.id === (a.a === n.id ? a.b : a.a))!).filter(Boolean);
                return (
                  <li key={n.id} className="border-b border-border py-2">
                    <a href={n.tipo === 'fantasma' ? undefined : href({ s: 'pagina', esp, id: n.id })} onClick={n.tipo === 'fantasma' ? () => abrir(n) : undefined} className={cn('font-medium hover:underline', n.tipo === 'fantasma' && 'cursor-pointer text-text-muted')}>{n.icono} {n.titulo}</a>
                    <span className="ml-2 text-xs text-text-muted">{n.grado} enlace{n.grado === 1 ? '' : 's'}</span>
                    {vec.length > 0 && <p className="mt-0.5 text-xs text-text-muted">↔ {vec.map((v) => v.titulo).join(', ')}</p>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <GrafoCanvas className="min-h-0 flex-1" nodos={g.nodos} aristas={g.aristas} resaltar={q} onAbrir={abrir}
              descripcion={`Grafo con ${g.nodos.length} páginas y ${g.aristas.length} enlaces. Usa «Ver como lista» para recorrerlo con el teclado.`} />
          )}
      </div>
    </Shell>
  );
}
