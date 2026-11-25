import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import * as DialogP from '@radix-ui/react-dialog';
import { Search } from 'lucide-react';
import { cn } from './cn';
import { Kbd } from './base';

export const normalizar = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/* ---------- CommandList: base del menú /, autocompletado [[ ]], búsqueda y paleta ---------- */
export interface CommandItem {
  id: string;
  label: string;
  group?: string;
  icon?: ReactNode;
  hint?: string;      // texto secundario (ruta, fragmento, descripción)
  shortcut?: string;
  keywords?: string;
}

interface CommandListProps {
  items: CommandItem[];
  query: string;
  onSelect: (item: CommandItem) => void;
  empty?: ReactNode;
  footerCreate?: string; // "Crear página «x»" cuando no hay coincidencia exacta
  onCreate?: () => void;
  listId?: string;
  activeIndex?: number;
  onActiveChange?: (i: number) => void;
}

export function filtrar(items: CommandItem[], q: string) {
  const n = normalizar(q.trim());
  if (!n) return items;
  return items.filter((i) => normalizar(`${i.label} ${i.keywords ?? ''} ${i.group ?? ''}`).includes(n));
}

/** Lista con roles ARIA listbox/option. El teclado lo controla quien tenga el foco (input o editor). */
export function CommandList({ items, query, onSelect, empty, footerCreate, onCreate, listId, activeIndex = 0, onActiveChange }: CommandListProps) {
  const res = useMemo(() => filtrar(items, query), [items, query]);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);
  let lastGroup: string | undefined;
  const total = res.length + (footerCreate ? 1 : 0);
  return (
    <div ref={ref} id={listId} role="listbox" className="max-h-80 overflow-auto p-1 text-sm">
      {res.length === 0 && !footerCreate && <div className="px-2 py-6 text-center text-text-muted">{empty ?? 'Sin resultados'}</div>}
      {res.map((it, i) => {
        const header = it.group && it.group !== lastGroup ? it.group : null;
        lastGroup = it.group;
        return (
          <div key={it.id}>
            {header && <div className="px-2 pb-1 pt-2 text-xs font-medium text-text-muted">{header}</div>}
            <div
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === activeIndex}
              onMouseMove={() => onActiveChange?.(i)}
              onMouseDown={(e) => { e.preventDefault(); onSelect(it); }}
              className={cn('flex min-h-8 cursor-default items-center gap-2.5 rounded-sm px-2 py-1', i === activeIndex && 'bg-surface-hover')}
            >
              {it.icon && <span className="flex size-6 shrink-0 items-center justify-center rounded-sm border border-border bg-bg text-text-muted [&_svg]:size-4">{it.icon}</span>}
              <span className="min-w-0 flex-1">
                <span className="block truncate">{it.label}</span>
                {it.hint && <span className="block truncate text-xs text-text-muted">{it.hint}</span>}
              </span>
              {it.shortcut && <Kbd>{it.shortcut}</Kbd>}
            </div>
          </div>
        );
      })}
      {footerCreate && (
        <div
          role="option"
          aria-selected={activeIndex === total - 1}
          onMouseMove={() => onActiveChange?.(total - 1)}
          onMouseDown={(e) => { e.preventDefault(); onCreate?.(); }}
          className={cn('mt-1 flex h-8 items-center gap-2 rounded-sm border-t border-border px-2 text-text-muted', activeIndex === total - 1 && 'bg-surface-hover text-text')}
        >
          + {footerCreate}
        </div>
      )}
    </div>
  );
}

/** Hook de teclado compartido: ↑ ↓ Enter Escape. */
export function useListKeys(count: number, onEnter: (i: number) => void, onEscape?: () => void) {
  const [active, setActive] = useState(0);
  useEffect(() => { if (active >= count) setActive(Math.max(0, count - 1)); }, [count, active]);
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (count ? (a + 1) % count : 0)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (count ? (a - 1 + count) % count : 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); onEnter(active); }
    else if (e.key === 'Escape') { onEscape?.(); }
  };
  return { active, setActive, onKeyDown };
}

/* ---------- SlashMenu / LinkSuggest: CommandList flotante anclado al cursor ---------- */
export function FloatingList({ title, children, style }: { title?: string; children: ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={style} className="anim-pop z-50 w-72 rounded-lg border border-border bg-bg shadow-pop">
      {title && <div className="border-b border-border px-3 py-1.5 text-xs text-text-muted">{title}</div>}
      {children}
    </div>
  );
}

/* ---------- CommandPalette (Ctrl+K búsqueda, Ctrl+P comandos) ---------- */
export function CommandPalette({ open, onOpenChange, items, placeholder, onSelect, onCreate }: {
  open: boolean; onOpenChange: (o: boolean) => void; items: CommandItem[]; placeholder: string;
  onSelect: (i: CommandItem) => void; onCreate?: (q: string) => void;
}) {
  const [q, setQ] = useState('');
  const listId = useId();
  const res = filtrar(items, q);
  const create = onCreate && q.trim() && !res.some((r) => normalizar(r.label) === normalizar(q)) ? `Crear página «${q.trim()}»` : undefined;
  const count = res.length + (create ? 1 : 0);
  const close = () => { onOpenChange(false); setQ(''); };
  const keys = useListKeys(count, (i) => {
    if (i < res.length) onSelect(res[i]); else if (create) onCreate!(q.trim());
    close();
  });
  return (
    <DialogP.Root open={open} onOpenChange={(o) => (o ? onOpenChange(o) : close())}>
      <DialogP.Portal>
        <DialogP.Overlay className="anim-fade fixed inset-0 z-40 bg-overlay/30" />
        <DialogP.Content className="anim-pop fixed left-1/2 top-[14vh] z-50 w-[min(620px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-lg border border-border bg-bg shadow-modal">
          <DialogP.Title className="sr-only">{placeholder}</DialogP.Title>
          <div className="flex h-12 items-center gap-2 border-b border-border px-4">
            <Search className="size-4 text-text-muted" />
            <input
              autoFocus
              value={q}
              onChange={(e) => { setQ(e.target.value); keys.setActive(0); }}
              onKeyDown={keys.onKeyDown}
              placeholder={placeholder}
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={`${listId}-${keys.active}`}
              className="flex-1 bg-transparent text-base outline-none placeholder:text-text-muted focus-visible:outline-none"
            />
            <Kbd>Esc</Kbd>
          </div>
          <CommandList listId={listId} items={items} query={q} activeIndex={keys.active} onActiveChange={keys.setActive}
            onSelect={(i) => { onSelect(i); close(); }} footerCreate={create} onCreate={() => { onCreate?.(q.trim()); close(); }}
            empty="No hay nada con ese nombre. Prueba con otra palabra." />
          <div className="flex gap-4 border-t border-border px-4 py-2 text-xs text-text-muted">
            <span><Kbd>↑</Kbd> <Kbd>↓</Kbd> moverse</span>
            <span><Kbd>↵</Kbd> abrir</span>
          </div>
        </DialogP.Content>
      </DialogP.Portal>
    </DialogP.Root>
  );
}
