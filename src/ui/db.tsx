import { useState, type ReactNode } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight, Filter, Plus, Table2, Columns3, CalendarDays, List, LayoutGrid } from 'lucide-react';
import { cn } from './cn';
import { Button, IconButton } from './base';

/* ---------- ViewTabs: pestañas de vista de una base (S11-S14) ---------- */
export type ViewType = 'tabla' | 'tablero' | 'lista' | 'galeria' | 'calendario';
export const viewIcon: Record<ViewType, ReactNode> = {
  tabla: <Table2 />, tablero: <Columns3 />, lista: <List />, galeria: <LayoutGrid />, calendario: <CalendarDays />,
};
export function ViewTabs({ views, active, onChange }: { views: { id: string; name: string; type: ViewType }[]; active: string; onChange: (id: string) => void }) {
  return (
    <div role="tablist" aria-label="Vistas" className="flex items-center gap-0.5 border-b border-border">
      {views.map((v) => (
        <button
          key={v.id}
          role="tab"
          aria-selected={v.id === active}
          onClick={() => onChange(v.id)}
          className={cn(
            '-mb-px flex h-8 items-center gap-1.5 border-b-2 px-2 text-sm [&_svg]:size-4',
            v.id === active ? 'border-text font-medium text-text' : 'border-transparent text-text-muted hover:text-text',
          )}
        >
          {viewIcon[v.type]}
          {v.name}
        </button>
      ))}
      <IconButton size="sm" label="Añadir vista" className="ml-1"><Plus /></IconButton>
    </div>
  );
}

/* ---------- FilterBar ---------- */
export function FilterBar({ filters, sorts }: { filters: string[]; sorts: string[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 py-2">
      {filters.map((f) => (
        <button key={f} className="flex h-6 items-center gap-1 rounded-pill border border-accent bg-accent-soft px-2 text-xs text-accent">
          <Filter className="size-3" /> {f}
        </button>
      ))}
      {sorts.map((s) => (
        <button key={s} className="flex h-6 items-center gap-1 rounded-pill border border-border px-2 text-xs text-text-muted hover:bg-surface-hover">
          <ArrowUpDown className="size-3" /> {s}
        </button>
      ))}
      <Button size="sm" variant="ghost" icon={<Filter className="size-3.5" />}>Filtrar</Button>
      <Button size="sm" variant="ghost" icon={<ArrowUpDown className="size-3.5" />}>Ordenar</Button>
      <span className="flex-1" />
      <Button size="sm" variant="primary" icon={<Plus className="size-3.5" />}>Nuevo</Button>
    </div>
  );
}

/* ---------- Card: tablero, galería y calendario ---------- */
export function Card({ title, cover, children, dragging, compact }: { title: string; cover?: string; children?: ReactNode; dragging?: boolean; compact?: boolean }) {
  return (
    <div
      tabIndex={0}
      className={cn(
        'cursor-pointer overflow-hidden rounded-md bg-bg text-sm shadow-card transition-shadow hover:bg-surface',
        dragging && 'rotate-1 shadow-pop',
      )}
    >
      {cover && <div className="h-24 bg-cover bg-center" style={{ background: cover }} aria-hidden />}
      <div className={cn('flex flex-col items-start gap-1.5', compact ? 'px-1.5 py-0.5' : 'p-2.5')}>
        <span className={cn('font-medium', compact && 'w-full truncate text-xs')}>{title || 'Sin título'}</span>
        {children}
      </div>
    </div>
  );
}

/* ---------- MonthGrid: base del date picker y del calendario (S13, S17) ---------- */
const DIAS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
function monthMatrix(y: number, m: number) {
  const first = new Date(y, m, 1);
  const offset = (first.getDay() + 6) % 7; // semana empieza en lunes
  const start = new Date(y, m, 1 - offset);
  return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function DatePicker({ value, onChange, today = new Date() }: { value?: string; onChange?: (iso: string) => void; today?: Date }) {
  const [cur, setCur] = useState(() => (value ? new Date(value + 'T00:00:00') : today));
  const days = monthMatrix(cur.getFullYear(), cur.getMonth());
  return (
    <div className="w-64 text-sm">
      <div className="mb-2 flex items-center">
        <span className="flex-1 font-medium capitalize">{cur.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}</span>
        <IconButton size="sm" label="Mes anterior" onClick={() => setCur(new Date(cur.getFullYear(), cur.getMonth() - 1, 1))}><ChevronLeft /></IconButton>
        <IconButton size="sm" label="Mes siguiente" onClick={() => setCur(new Date(cur.getFullYear(), cur.getMonth() + 1, 1))}><ChevronRight /></IconButton>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center" role="group" aria-label="Días del mes">
        {DIAS.map((d) => <span key={d} aria-hidden className="py-1 text-xs text-text-muted">{d}</span>)}
        {days.map((d) => {
          const k = iso(d);
          const out = d.getMonth() !== cur.getMonth();
          return (
            <button
              key={k}
              aria-pressed={k === value}
              aria-current={k === iso(today) ? 'date' : undefined}
              onClick={() => onChange?.(k)}
              aria-label={d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}
              className={cn(
                'h-8 rounded-sm tabular-nums hover:bg-surface-hover',
                out && 'text-text-muted',
                k === iso(today) && 'font-semibold text-accent',
                k === value && 'bg-accent text-on-accent hover:bg-accent-hover',
              )}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface CalEvent { date: string; title: string; color?: string }
export function CalendarMonth({ year, month, events, today = new Date(), maxPerDay = 3 }: { year: number; month: number; events: CalEvent[]; today?: Date; maxPerDay?: number }) {
  const days = monthMatrix(year, month);
  return (
    <div role="grid" aria-label="Calendario" className="overflow-hidden rounded-md border border-border">
      <div className="grid grid-cols-7 border-b border-border bg-surface text-xs text-text-muted">
        {DIAS.map((d) => <div key={d} className="px-2 py-1.5">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d, i) => {
          const k = iso(d);
          const evs = events.filter((e) => e.date === k);
          const isToday = k === iso(today);
          const weekend = i % 7 >= 5;
          return (
            <div key={k} role="gridcell" className={cn('group min-h-24 border-b border-r border-border p-1 [&:nth-child(7n)]:border-r-0', weekend && 'bg-surface/60', d.getMonth() !== month && 'text-text-muted')}>
              <div className="mb-1 flex items-center justify-between">
                <span className={cn('flex size-6 items-center justify-center rounded-pill text-xs tabular-nums', isToday && 'bg-accent font-semibold text-on-accent')}>{d.getDate()}</span>
                <IconButton size="sm" label={`Crear el ${d.getDate()}`} className="opacity-0 group-hover:opacity-100"><Plus /></IconButton>
              </div>
              <div className="flex flex-col gap-0.5">
                {evs.slice(0, maxPerDay).map((e) => <Card key={e.title} title={e.title} compact />)}
                {evs.length > maxPerDay && <button className="px-1.5 text-left text-xs text-text-muted hover:text-text">+{evs.length - maxPerDay} más</button>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- EmptyState ---------- */
export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <span className="flex size-10 items-center justify-center rounded-lg bg-surface text-text-muted [&_svg]:size-5">{icon}</span>
      <p className="font-medium">{title}</p>
      {text && <p className="max-w-xs text-sm text-text-muted">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
