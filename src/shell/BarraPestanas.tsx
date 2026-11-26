// Barra de pestañas (solo escritorio, y solo si hay dos o más abiertas: con una no hace falta).
import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { X } from 'lucide-react';
import { db } from '../data/db';
import { href, useRuta } from '../lib/router';
import { usePestanas } from '../lib/pestanas';
import { cn } from '../ui/cn';

export function BarraPestanas({ esp }: { esp: string }) {
  const lista = usePestanas((s) => s.porEspacio[esp]);
  const { cerrar, quitarPaginas } = usePestanas.getState();
  const ruta = useRuta();
  const ids = lista?.ids ?? [];
  const paginas = useLiveQuery(() => db.paginas.bulkGet(ids), [ids.join('|')]);
  // pestañas de páginas que ya no existen o están en la papelera: fuera
  useEffect(() => {
    if (!paginas) return;
    const muertas = ids.filter((_, i) => !paginas[i] || paginas[i]!.enPapeleraEn || paginas[i]!.espacioId !== esp);
    if (muertas.length) quitarPaginas(esp, muertas);
  }, [paginas]); // eslint-disable-line react-hooks/exhaustive-deps
  if (ids.length < 2 || !paginas) return null;
  const activa = ruta.s === 'pagina' ? ruta.id : null;
  return (
    <nav aria-label="Pestañas" className="hidden shrink-0 border-b border-border bg-surface md:block">
      <ul className="flex min-w-0 items-end gap-px overflow-x-auto px-2 pt-1">
        {ids.map((id, i) => {
          const p = paginas[i];
          if (!p) return null;
          const titulo = p.titulo || 'Sin título';
          const es = id === activa;
          return (
            <li key={id} className={cn('group flex max-w-52 min-w-24 shrink items-center rounded-t-md border border-b-0 text-sm', es ? 'border-border bg-bg font-medium text-text' : 'border-transparent text-text-muted hover:bg-surface-hover')}
              onAuxClick={(e) => { if (e.button === 1) { e.preventDefault(); cerrar(esp, id); } }}>
              <a href={href({ s: 'pagina', esp, id })} aria-current={es ? 'page' : undefined} className="flex min-w-0 flex-1 items-center gap-1.5 py-1.5 pl-2.5 pr-1 outline-offset-[-2px]">
                {p.icono && <span className="shrink-0">{p.icono}</span>}<span className="truncate">{titulo}</span>
              </a>
              <button aria-label={`Cerrar pestaña ${titulo}`} title="Cerrar (clic central)" onClick={() => cerrar(esp, id)}
                className={cn('mr-1 rounded-xs p-0.5 text-text-muted hover:bg-surface-active hover:text-text focus:opacity-100', es ? 'opacity-100' : 'opacity-0 group-hover:opacity-100')}>
                <X className="size-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
