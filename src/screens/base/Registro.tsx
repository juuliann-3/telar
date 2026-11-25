// S15 Registro abierto como página (panel lateral) y propiedades tipadas de un registro.
import { lazy, Suspense, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import * as DialogP from '@radix-ui/react-dialog';
import { Maximize2, Trash2, X } from 'lucide-react';
import { db, type Pagina } from '../../data/db';
import { aPapelera, guardarCuerpo, renombrarPagina, restaurar } from '../../data/repo';
import { type DefProp, NOMBRE_TIPO } from '../../data/bases';
import { IconButton } from '../../ui/base';
import { useToast } from '../../ui/overlays';
import { href } from '../../lib/router';
import { iconoTipo } from './iconos';
import { Celda } from './Celda';

const Editor = lazy(() => import('../../editor/Editor'));

export function RegistroProps({ base, p }: { base: Pagina; p: Pagina }) {
  const props = base.base?.propiedades ?? [];
  if (!props.length) return null;
  return (
    <div className="my-3 flex flex-col gap-0.5" aria-label="Propiedades">
      {props.map((d: DefProp) => (
        <div key={d.clave} className="grid grid-cols-[minmax(110px,160px)_1fr] items-center gap-1">
          <span className="flex items-center gap-2 truncate px-1.5 text-sm text-text-muted [&_svg]:size-4" title={NOMBRE_TIPO[d.tipo]}>{iconoTipo[d.tipo]}{d.nombre}</span>
          <Celda baseId={base.id} def={d} p={p} className="rounded-sm" />
        </div>
      ))}
    </div>
  );
}

export function RegistroPanel({ base, id, onClose }: { base: Pagina; id: string | null; onClose: () => void }) {
  const p = useLiveQuery(() => (id ? db.paginas.get(id) : undefined), [id]);
  const [titulo, setTitulo] = useState('');
  const toast = useToast();
  useEffect(() => setTitulo(p?.titulo ?? ''), [p?.id, p?.titulo]);
  return (
    <DialogP.Root open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogP.Portal>
        <DialogP.Overlay className="anim-fade fixed inset-0 z-40 bg-overlay/30" />
        <DialogP.Content aria-describedby={undefined} className="anim-slide fixed inset-y-0 right-0 z-50 flex w-full max-w-[min(860px,100vw)] flex-col border-l border-border bg-bg shadow-modal outline-none">
          <div className="flex h-11 shrink-0 items-center gap-1 border-b border-border px-2">
            <DialogP.Close asChild><IconButton label="Cerrar"><X /></IconButton></DialogP.Close>
            {p && <a href={href({ s: 'pagina', esp: p.espacioId, id: p.id })} className="flex h-7 items-center gap-1.5 rounded-sm px-2 text-sm text-text-muted hover:bg-surface-hover hover:text-text" onClick={onClose}><Maximize2 className="size-4" /> Abrir como página</a>}
            <span className="flex-1 truncate px-2 text-xs text-text-muted">{base.icono} {base.titulo}</span>
            {p && <IconButton label="Mover a la papelera" onClick={async () => { await aPapelera(p.id); onClose(); toast({ kind: 'success', text: 'Registro a la papelera', action: { label: 'Deshacer', run: () => restaurar(p.id) } }); }}><Trash2 /></IconButton>}
          </div>
          {p ? (
            <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-24 pt-8 md:px-14">
              <DialogP.Title asChild>
                <input value={titulo} onChange={(e) => setTitulo(e.target.value)} onBlur={() => titulo.trim() !== p.titulo && renombrarPagina(p.id, titulo)}
                  onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                  placeholder="Sin título" aria-label="Título del registro" className="w-full bg-transparent text-h1 outline-none placeholder:text-text-muted focus-visible:outline-none" />
              </DialogP.Title>
              <RegistroProps base={base} p={p} />
              <hr className="my-4 border-border" />
              <div className="-mx-[54px]">
                <Suspense fallback={null}><Editor key={p.id} pagina={p} onCambio={(md) => guardarCuerpo(p.id, md)} /></Suspense>
              </div>
            </div>
          ) : <DialogP.Title className="sr-only">Registro</DialogP.Title>}
        </DialogP.Content>
      </DialogP.Portal>
    </DialogP.Root>
  );
}
