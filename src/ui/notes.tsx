import { useState, type ReactNode } from 'react';
import {
  Bold, ChevronRight, Code, FileText, GripVertical, Italic, Link2, MoreHorizontal, Plus, Strikethrough,
  Calendar as CalIcon, CheckSquare, Hash, Link as LinkIcon, List as ListIcon, Sigma, Type, ArrowUpRight, Lightbulb,
} from 'lucide-react';
import { cn } from './cn';
import { Checkbox, IconButton, Pill, type PillColor } from './base';

/* ---------- TreeItem: fila del árbol de páginas (S03) ---------- */
export interface TreeNode { id: string; title: string; icon?: string; children?: TreeNode[] }

export function TreeItem({ node, depth = 0, selectedId, onSelect, dropTargetId }: {
  node: TreeNode; depth?: number; selectedId?: string; onSelect?: (id: string) => void; dropTargetId?: string;
}) {
  const [open, setOpen] = useState(depth === 0);
  const hasKids = !!node.children?.length;
  const selected = node.id === selectedId;
  return (
    <li role="treeitem" aria-expanded={hasKids ? open : undefined} aria-selected={selected} aria-level={depth + 1}>
      <div
        className={cn(
          'group flex h-7 cursor-pointer items-center gap-1 rounded-sm pr-1 text-sm text-text-muted hover:bg-surface-hover',
          selected && 'bg-surface-active font-medium text-text',
          node.id === dropTargetId && 'outline-2 outline-accent -outline-offset-2 bg-accent-soft',
        )}
        style={{ paddingLeft: 4 + depth * 16 }}
        onClick={() => onSelect?.(node.id)}
      >
        <button
          tabIndex={-1}
          aria-label={open ? 'Plegar' : 'Desplegar'}
          onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
          className="flex size-5 shrink-0 items-center justify-center rounded-xs hover:bg-surface-active"
        >
          {hasKids ? <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} /> : <span className="size-1 rounded-pill bg-border-input" />}
        </button>
        <span className="w-5 shrink-0 text-center">{node.icon ?? <FileText className="inline size-4" />}</span>
        <span className="min-w-0 flex-1 truncate">{node.title || 'Sin título'}</span>
        <span className="hidden items-center group-hover:flex">
          <IconButton size="sm" label="Más acciones"><MoreHorizontal /></IconButton>
          <IconButton size="sm" label="Añadir subpágina"><Plus /></IconButton>
        </span>
      </div>
      {hasKids && open && (
        <ul role="group">
          {node.children!.map((c) => <TreeItem key={c.id} node={c} depth={depth + 1} selectedId={selectedId} onSelect={onSelect} dropTargetId={dropTargetId} />)}
        </ul>
      )}
    </li>
  );
}

/* ---------- BlockRow: envoltorio visual de cada bloque del editor (S04) ---------- */
export function BlockRow({ children, selected, dragging, indent = 0 }: { children: ReactNode; selected?: boolean; dragging?: boolean; indent?: number }) {
  return (
    <div
      className={cn('group relative -ml-12 flex items-start rounded-sm pl-12', selected && 'bg-accent-soft', dragging && 'opacity-40')}
      style={{ marginLeft: `calc(-3rem + ${indent * 24}px)` }}
    >
      <div className="absolute left-0 top-0.5 flex opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
        <IconButton size="sm" label="Insertar bloque debajo"><Plus /></IconButton>
        <IconButton size="sm" label="Arrastrar o abrir menú del bloque" className="cursor-grab"><GripVertical /></IconButton>
      </div>
      <div className="min-w-0 flex-1 py-[3px]">{children}</div>
    </div>
  );
}

/* Tipografía de bloques. El editor real (BlockNote) recibe estas clases. */
export const blockText = {
  title: 'text-title tracking-tight',
  h1: 'text-h1 mt-6',
  h2: 'text-h2 mt-5',
  h3: 'text-h3 mt-4',
  p: 'text-base',
  quote: 'border-l-[3px] border-text pl-4 text-base',
  code: 'rounded-md bg-surface p-4 font-mono text-sm leading-6',
};

export function WikiLink({ children, missing }: { children: ReactNode; missing?: boolean }) {
  return (
    <a href="#" className={cn('rounded-xs underline decoration-1 underline-offset-2', missing ? 'text-text-muted decoration-dashed decoration-text-muted' : 'text-accent decoration-accent/40 hover:decoration-accent')}>
      {children}
    </a>
  );
}
export function TagInline({ children }: { children: ReactNode }) {
  return <a href="#" className="rounded-xs bg-accent-soft px-1 text-accent hover:underline">#{children}</a>;
}
export function TodoLine({ done, children }: { done?: boolean; children: ReactNode }) {
  return (
    <label className="flex items-start gap-2">
      <Checkbox defaultChecked={done} className="mt-[5px]" />
      <span className={cn(done && 'text-text-muted line-through')}>{children}</span>
    </label>
  );
}
export function Callout({ icon = <Lightbulb className="size-5" />, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div role="note" className="flex gap-3 rounded-md bg-surface p-4">
      <span className="shrink-0 text-text-muted">{icon}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
export function ToggleBlock({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button aria-expanded={open} onClick={() => setOpen(!open)} className="flex items-center gap-1 text-left">
        <ChevronRight className={cn('size-4 text-text-muted transition-transform', open && 'rotate-90')} />
        <span>{summary}</span>
      </button>
      {open && <div className="pl-5 pt-1">{children}</div>}
    </div>
  );
}

/* ---------- FormatToolbar: barra flotante al seleccionar texto ---------- */
export function FormatToolbar() {
  const [on, setOn] = useState<Record<string, boolean>>({ bold: true });
  const t = (k: string) => setOn((s) => ({ ...s, [k]: !s[k] }));
  return (
    <div role="toolbar" aria-label="Formato de texto" className="anim-pop inline-flex items-center gap-0.5 rounded-md border border-border bg-bg p-0.5 shadow-pop">
      <IconButton label="Negrita (Ctrl+B)" active={on.bold} onClick={() => t('bold')}><Bold /></IconButton>
      <IconButton label="Cursiva (Ctrl+I)" active={on.italic} onClick={() => t('italic')}><Italic /></IconButton>
      <IconButton label="Tachado" active={on.strike} onClick={() => t('strike')}><Strikethrough /></IconButton>
      <IconButton label="Código" active={on.code} onClick={() => t('code')}><Code /></IconButton>
      <span className="mx-0.5 h-4 w-px bg-border" />
      <IconButton label="Enlazar página [[ ]]"><Link2 /></IconButton>
      <button className="flex h-7 items-center gap-1 rounded-sm px-2 text-sm text-text-muted hover:bg-surface-hover" aria-label="Color de texto">
        <span className="font-semibold text-tag-red-text">A</span>
      </button>
    </div>
  );
}

/* ---------- Propiedades (S04 cabecera, S15, S16) ---------- */
export type PropType = 'texto' | 'numero' | 'seleccion' | 'multiseleccion' | 'fecha' | 'casilla' | 'url' | 'relacion' | 'formula';
export const propIcon: Record<PropType, ReactNode> = {
  texto: <Type />, numero: <Hash />, seleccion: <ChevronRight className="rotate-90" />, multiseleccion: <ListIcon />,
  fecha: <CalIcon />, casilla: <CheckSquare />, url: <LinkIcon />, relacion: <ArrowUpRight />, formula: <Sigma />,
};
export type PropValue =
  | { type: 'texto' | 'url' | 'formula'; value: string }
  | { type: 'numero'; value: number | null }
  | { type: 'seleccion'; value: { label: string; color: PillColor } | null }
  | { type: 'multiseleccion'; value: { label: string; color: PillColor }[] }
  | { type: 'fecha'; value: string | null }
  | { type: 'casilla'; value: boolean }
  | { type: 'relacion'; value: string[] };

export function PropertyCell({ p, invalid, inTable }: { p: PropValue; invalid?: boolean; inTable?: boolean }) {
  const empty = <span className="text-text-muted">Vacío</span>;
  let body: ReactNode;
  switch (p.type) {
    case 'texto': case 'formula': body = p.value || empty; break;
    case 'url': body = p.value ? <a href={p.value} className="truncate text-accent underline">{p.value.replace(/^https?:\/\//, '')}</a> : empty; break;
    case 'numero': body = p.value ?? empty; break;
    case 'seleccion': body = p.value ? <Pill color={p.value.color}>{p.value.label}</Pill> : empty; break;
    case 'multiseleccion': body = p.value.length ? <span className="flex flex-wrap gap-1">{p.value.map((v) => <Pill key={v.label} color={v.color}>{v.label}</Pill>)}</span> : empty; break;
    case 'fecha': body = p.value ? new Date(p.value + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : empty; break;
    case 'casilla': body = <Checkbox defaultChecked={p.value} />; break;
    case 'relacion': body = p.value.length ? <span className="flex flex-wrap gap-2">{p.value.map((v) => <WikiLink key={v}>{v}</WikiLink>)}</span> : empty; break;
  }
  return (
    <div className={cn('flex min-h-7 min-w-0 items-center rounded-sm px-1.5 text-sm hover:bg-surface-hover', invalid && 'outline-1 outline-danger', p.type === 'numero' && 'tabular-nums', p.type === 'numero' && inTable && 'justify-end')}>
      {body}
    </div>
  );
}

export function PropertyRow({ name, p }: { name: string; p: PropValue }) {
  return (
    <div className="grid grid-cols-[160px_1fr] items-start gap-1">
      <button className="flex h-7 items-center gap-2 rounded-sm px-1.5 text-left text-sm text-text-muted hover:bg-surface-hover [&_svg]:size-4">
        {propIcon[p.type]}
        <span className="truncate">{name}</span>
      </button>
      <PropertyCell p={p} />
    </div>
  );
}
