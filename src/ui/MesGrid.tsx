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

export type ModoCal = 'mes' | 'semana';
const lunesDe = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));

export function useMes(inicial = new Date(), clave?: string) {
  const [cur, setCur] = useState(() => new Date(inicial.getFullYear(), inicial.getMonth(), 1));
  const [lunes, setLunes] = useState(() => lunesDe(inicial));
  const [modo, setModoSt] = useState<ModoCal>(() => { try { return (clave && (localStorage.getItem(`modo-cal:${clave}`) as ModoCal)) || 'mes'; } catch { return 'mes'; } });
  const setModo = (m: ModoCal) => {
    setModoSt(m);
    try { if (clave) localStorage.setItem(`modo-cal:${clave}`, m); } catch { /* */ }
    // al cambiar de modo se conserva el periodo: la semana dentro del mes visible, o el mes de la semana
    if (m === 'semana') { const hoy = new Date(); setLunes(lunesDe(hoy.getMonth() === cur.getMonth() && hoy.getFullYear() === cur.getFullYear() ? hoy : cur)); }
    else setCur(new Date(lunes.getFullYear(), lunes.getMonth(), 1));
  };
  const mover = (n: number) => {
    if (modo === 'mes') setCur((c) => new Date(c.getFullYear(), c.getMonth() + n, 1));
    else setLunes((l) => new Date(l.getFullYear(), l.getMonth(), l.getDate() + 7 * n));
  };
  return {
    cur, lunes, modo, setModo,
    anterior: () => mover(-1),
    siguiente: () => mover(1),
    hoy: () => { const h = new Date(); setCur(new Date(h.getFullYear(), h.getMonth(), 1)); setLunes(lunesDe(h)); },
    dias: (): Date[] => (modo === 'mes' ? matrizMes(cur.getFullYear(), cur.getMonth()) : Array.from({ length: 7 }, (_, i) => new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + i))),
  };
}

const may = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
export function tituloPeriodo(mes: ReturnType<typeof useMes>): string {
  if (mes.modo === 'mes') return may(mes.cur.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }));
  const a = mes.lunes; const b = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 6);
  const mismoMes = a.getMonth() === b.getMonth();
  return `${a.getDate()}${mismoMes ? '' : ' de ' + a.toLocaleDateString('es-ES', { month: 'long' })} – ${b.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}`;
}

export function CabeceraMes({ mes, extra, conSemana = true }: { mes: ReturnType<typeof useMes>; extra?: ReactNode; conSemana?: boolean }) {
  const unidad = mes.modo === 'mes' ? 'Mes' : 'Semana';
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <h2 className="text-h3" aria-live="polite">{tituloPeriodo(mes)}</h2>
      <span className="flex-1" />
      {extra}
      {conSemana && (
        <div role="radiogroup" aria-label="Vista del calendario" className="flex rounded-md border border-border p-0.5 text-sm">
          {(['mes', 'semana'] as ModoCal[]).map((m) => (
            <button key={m} role="radio" aria-checked={mes.modo === m} onClick={() => mes.setModo(m)}
              className={cn('h-7 rounded-sm px-2.5', mes.modo === m ? 'bg-surface-active text-text' : 'text-text-muted hover:text-text')}>
              {m === 'mes' ? 'Mes' : 'Semana'}
            </button>
          ))}
        </div>
      )}
      <Button size="sm" onClick={mes.hoy}>Hoy</Button>
      <IconButton label={`${unidad} anterior`} onClick={mes.anterior}><ChevronLeft /></IconButton>
      <IconButton label={`${unidad} siguiente`} onClick={mes.siguiente}><ChevronRight /></IconButton>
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
  if (!dias.length) return <p className="py-8 text-center text-sm text-text-muted">Este mes no tiene nada con fecha.</p>;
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

/** Vista semana: una columna por día con todo lo que tiene esa fecha (en móvil, un día debajo de otro). */
export function SemanaGrid({ mes, eventos, onAbrir, onMover, onCrear, onDia }: Props) {
  const dias = mes.dias();
  const hoy = fechaISO();
  const [arr, setArr] = useState<Evento | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  return (
    <div role="grid" aria-label={`Semana del ${tituloPeriodo(mes)}`} className="overflow-hidden rounded-md border border-border">
      <div role="row" className="grid grid-cols-1 sm:grid-cols-7">
        {dias.map((d, i) => {
          const k = fechaISO(d);
          const evs = eventos.filter((e) => e.fecha === k);
          return (
            <div key={k} role="gridcell"
              onDragOver={(e) => { if (arr && onMover) { e.preventDefault(); setSobre(k); } }}
              onDragLeave={() => setSobre((s) => (s === k ? null : s))}
              onDrop={(e) => { e.preventDefault(); if (arr && onMover && arr.fecha !== k) onMover(arr, k); setArr(null); setSobre(null); }}
              className={cn('group relative flex flex-col border-border p-2 sm:min-h-[60vh]', i < 6 && 'border-b sm:border-b-0 sm:border-r', i >= 5 && 'bg-surface/60', sobre === k && 'bg-accent-soft')}>
              <span className="sr-only">{d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
              <div className="mb-2 flex items-center gap-2" aria-hidden={false}>
                <span className="text-xs uppercase text-text-muted" aria-hidden>{DIAS[i]}</span>
                <button onClick={() => onDia?.(k)} disabled={!onDia} aria-label={onDia ? `Abrir nota del ${d.getDate()}` : undefined}
                  className={cn('flex size-7 items-center justify-center rounded-pill text-sm tabular-nums', onDia && 'hover:bg-surface-hover', k === hoy && 'bg-accent font-semibold text-on-accent hover:bg-accent-hover')}>{d.getDate()}</button>
                <span className="flex-1" />
                {onCrear && <IconButton size="sm" label={`Crear el ${d.getDate()}`} className="sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100" onClick={() => onCrear(k)}><Plus /></IconButton>}
              </div>
              <div className="flex flex-col gap-1">
                {evs.map((e) => (
                  <button key={e.id} draggable={!!onMover && e.arrastrable !== false}
                    onDragStart={(ev) => { setArr(e); ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', e.titulo); }}
                    onDragEnd={() => { setArr(null); setSobre(null); }}
                    onClick={() => onAbrir(e)}
                    className={cn('rounded-sm px-2 py-1.5 text-left text-sm shadow-card hover:bg-surface', e.tono === 'diaria' ? 'bg-accent-soft' : 'bg-bg', arr?.id === e.id && 'opacity-40')}>
                    {e.icono ? `${e.icono} ` : ''}{e.titulo || 'Sin título'}
                  </button>
                ))}
                {!evs.length && <span className="hidden text-xs text-text-muted sm:block">—</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
