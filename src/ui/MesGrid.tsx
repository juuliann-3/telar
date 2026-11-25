// Cuadrícula mensual con arrastrar y soltar: base del calendario de una base (S13) y del calendario global (S17).
import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { cn } from './cn';
import { Button, IconButton } from './base';
import { fechaISO } from '../data/text';

export interface Evento { id: string; fecha: string; titulo: string; icono?: string; arrastrable?: boolean; tono?: 'normal' | 'diaria' }

const DIAS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
export function matrizMes(y: number, m: number): Date[] {
  const offset = (new Date(y, m, 1).getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => new Date(y, m, 1 - offset + i));
}

export function useMes(inicial = new Date()) {
  const [cur, setCur] = useState(() => new Date(inicial.getFullYear(), inicial.getMonth(), 1));
  return {
    cur,
    anterior: () => setCur((c) => new Date(c.getFullYear(), c.getMonth() - 1, 1)),
    siguiente: () => setCur((c) => new Date(c.getFullYear(), c.getMonth() + 1, 1)),
    hoy: () => setCur(new Date(new Date().getFullYear(), new Date().getMonth(), 1)),
    rango: (): [string, string] => { const d = matrizMes(cur.getFullYear(), cur.getMonth()); return [fechaISO(d[0]), fechaISO(d[41])]; },
  };
}

export function CabeceraMes({ mes, extra }: { mes: ReturnType<typeof useMes>; extra?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <h2 className="text-h3" aria-live="polite">{((t) => t.charAt(0).toUpperCase() + t.slice(1))(mes.cur.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }))}</h2>
      <span className="flex-1" />
      {extra}
      <Button size="sm" onClick={mes.hoy}>Hoy</Button>
      <IconButton label="Mes anterior" onClick={mes.anterior}><ChevronLeft /></IconButton>
      <IconButton label="Mes siguiente" onClick={mes.siguiente}><ChevronRight /></IconButton>
    </div>
  );
}

interface Props {
  mes: ReturnType<typeof useMes>;
  eventos: Evento[];
  onAbrir: (e: Evento) => void;
  onMover?: (e: Evento, fecha: string) => void;
  onCrear?: (fecha: string) => void;
  onDia?: (fecha: string) => void;
  maxPorDia?: number;
}

export function MesGrid({ mes, eventos, onAbrir, onMover, onCrear, onDia, maxPorDia = 3 }: Props) {
  const dias = matrizMes(mes.cur.getFullYear(), mes.cur.getMonth());
  const hoy = fechaISO();
  const [arr, setArr] = useState<Evento | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [expandido, setExpandido] = useState<string | null>(null);
  const porDia = new Map<string, Evento[]>();
  for (const e of eventos) porDia.set(e.fecha, [...(porDia.get(e.fecha) ?? []), e]);
  return (
    <div role="grid" aria-label={`Calendario de ${mes.cur.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}`} className="overflow-hidden rounded-md border border-border">
      <div role="row" className="grid grid-cols-7 border-b border-border bg-surface text-xs text-text-muted">
        {DIAS.map((d) => <div role="columnheader" key={d} className="px-2 py-1.5">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {[0, 1, 2, 3, 4, 5].map((sem) => (
        <div role="row" key={sem} className="contents">
        {dias.slice(sem * 7, sem * 7 + 7).map((d, j) => {
          const i = sem * 7 + j;
          const k = fechaISO(d);
          const evs = porDia.get(k) ?? [];
          const fuera = d.getMonth() !== mes.cur.getMonth();
          const ver = expandido === k ? evs : evs.slice(0, maxPorDia);
          return (
            <div
              key={k} role="gridcell"
              onDragOver={(e) => { if (arr && onMover) { e.preventDefault(); setSobre(k); } }}
              onDragLeave={() => setSobre((s) => (s === k ? null : s))}
              onDrop={(e) => { e.preventDefault(); if (arr && onMover && arr.fecha !== k) onMover(arr, k); setArr(null); setSobre(null); }}
              className={cn('group relative min-h-24 border-b border-r border-border p-1 lg:min-h-28', i % 7 === 6 && 'border-r-0', i >= 35 && 'border-b-0', i % 7 >= 5 && 'bg-surface/60', fuera && 'text-text-muted', sobre === k && 'bg-accent-soft')}
            >
              <span className="sr-only">{d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
              <div className="mb-1 flex items-center justify-between">
                <button onClick={() => onDia?.(k)} disabled={!onDia} aria-label={onDia ? `Abrir nota del ${d.getDate()}` : undefined}
                  className={cn('flex size-6 items-center justify-center rounded-pill text-xs tabular-nums', onDia && 'hover:bg-surface-hover', k === hoy && 'bg-accent font-semibold text-on-accent hover:bg-accent-hover')}>
                  {d.getDate()}
                </button>
                {onCrear && <IconButton size="sm" label={`Crear el ${d.getDate()}`} className="opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => onCrear(k)}><Plus /></IconButton>}
              </div>
              <div className="flex flex-col gap-0.5">
                {ver.map((e) => (
                  <button
                    key={e.id} draggable={!!onMover && e.arrastrable !== false}
                    onDragStart={(ev) => { setArr(e); ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', e.titulo); }}
                    onDragEnd={() => { setArr(null); setSobre(null); }}
                    onClick={() => onAbrir(e)}
                    className={cn('truncate rounded-xs px-1.5 py-0.5 text-left text-xs shadow-card hover:bg-surface', e.tono === 'diaria' ? 'bg-accent-soft text-text' : 'bg-bg', arr?.id === e.id && 'opacity-40')}
                    title={e.titulo}
                  >
                    {e.icono ? `${e.icono} ` : ''}{e.titulo || 'Sin título'}
                  </button>
                ))}
                {evs.length > maxPorDia && expandido !== k && <button onClick={() => setExpandido(k)} className="px-1.5 text-left text-xs text-text-muted hover:text-text">+{evs.length - maxPorDia} más</button>}
              </div>
            </div>
          );
        })}
        </div>
        ))}
      </div>
    </div>
  );
}

/** Lista por días para pantallas estrechas. */
export function AgendaMes({ mes, eventos, onAbrir, onDia }: Pick<Props, 'mes' | 'eventos' | 'onAbrir' | 'onDia'>) {
  const y = mes.cur.getFullYear(), m = mes.cur.getMonth();
  const delMes = eventos.filter((e) => e.fecha.startsWith(`${y}-${String(m + 1).padStart(2, '0')}`)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const dias = [...new Set(delMes.map((e) => e.fecha))];
  if (!dias.length) return <p className="py-8 text-center text-sm text-text-muted">Nada con fecha este mes.</p>;
  return (
    <ol className="flex flex-col gap-3">
      {dias.map((k) => (
        <li key={k}>
          <button onClick={() => onDia?.(k)} className={cn('mb-1 text-xs font-medium capitalize text-text-muted', k === fechaISO() && 'text-accent')}>{new Date(k + 'T00:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</button>
          <ul className="flex flex-col gap-1">
            {delMes.filter((e) => e.fecha === k).map((e) => (
              <li key={e.id}><button onClick={() => onAbrir(e)} className={cn('w-full truncate rounded-md border border-border px-3 py-2 text-left text-sm hover:bg-surface', e.tono === 'diaria' && 'bg-accent-soft')}>{e.icono} {e.titulo || 'Sin título'}</button></li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
