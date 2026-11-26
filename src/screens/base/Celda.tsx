// Celda de propiedad: vista + editor según el tipo (S11, S15, S16).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as PopoverP from '@radix-ui/react-popover';
import { Check, Palette, Trash2, X } from 'lucide-react';
import type { Pagina } from '../../data/db';
import { asegurarOpcion, borrarOpcion, colorearOpcion, colorOpcion, setValor, type DefProp } from '../../data/bases';
import { Checkbox, NOMBRE_COLOR, PILL_COLORS, Pill, muestraCls } from '../../ui/base';
import { DatePicker } from '../../ui/db';
import { cn } from '../../ui/cn';
import { normalizar } from '../../data/text';

export const fechaCorta = (s: string) => {
  const d = new Date(s + 'T00:00:00');
  return isNaN(+d) ? s : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
};

export function ValorVista({ def, v, baseId: _b }: { def: DefProp; v: unknown; baseId?: string }) {
  void _b;
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return <span className="text-text-muted">Vacío</span>;
  switch (def.tipo) {
    case 'seleccion': return <Pill color={colorOpcion(def, String(v))}>{String(v)}</Pill>;
    case 'multiseleccion': return <span className="flex flex-wrap gap-1">{(v as string[]).map((x) => <Pill key={x} color={colorOpcion(def, x)}>{x}</Pill>)}</span>;
    case 'fecha': return <span className="whitespace-nowrap">{fechaCorta(String(v))}</span>;
    case 'casilla': return <span aria-label={v ? 'Sí' : 'No'}>{v ? '☑' : '☐'}</span>;
    case 'url': return <a href={String(v)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="truncate text-accent underline">{String(v).replace(/^https?:\/\//, '')}</a>;
    case 'numero': return <span className="tabular-nums">{Number(v).toLocaleString('es-ES')}</span>;
    default: return <span className="truncate">{String(v)}</span>;
  }
}

/** Editor de selección/multiselección: buscar, elegir, crear opción y borrar opción. */
function EditorOpciones({ baseId, def, p, cerrar }: { baseId: string; def: DefProp; p: Pagina; cerrar: () => void }) {
  const [q, setQ] = useState('');
  const [pintando, setPintando] = useState<string | null>(null);
  const multi = def.tipo === 'multiseleccion';
  const actual = p.propiedades[def.clave];
  const sel = new Set(multi ? ((actual as string[]) ?? []) : actual ? [String(actual)] : []);
  const ops = (def.opciones ?? []).filter((o) => normalizar(o.valor).includes(normalizar(q)));
  const exacta = (def.opciones ?? []).some((o) => normalizar(o.valor) === normalizar(q));
  const elegir = async (v: string) => {
    if (multi) await setValor(p.id, def.clave, sel.has(v) ? [...sel].filter((x) => x !== v) : [...sel, v]);
    else { await setValor(p.id, def.clave, sel.has(v) ? undefined : v); cerrar(); }
  };
  const crear = async () => { const v = q.trim(); if (!v) return; await asegurarOpcion(baseId, def.clave, v); await elegir(v); setQ(''); };
  return (
    <div className="w-60">
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={multi ? 'Buscar o crear opciones' : 'Buscar o crear opción'} aria-label="Buscar opción"
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (ops[0] && (exacta || !q.trim())) elegir(ops[0].valor); else crear(); } }}
        className="mb-1 h-8 w-full rounded-sm border border-border-input bg-bg px-2 text-sm outline-none focus:border-accent" />
      <ul role="listbox" aria-multiselectable={multi} className="max-h-60 overflow-auto">
        {ops.map((o) => (
          <li key={o.valor} role="option" aria-selected={sel.has(o.valor)} className="group flex flex-wrap items-center gap-1 rounded-sm px-1 hover:bg-surface-hover">
            <button className="flex h-7 flex-1 items-center gap-2 text-left" onClick={() => elegir(o.valor)}>
              <span className="w-4">{sel.has(o.valor) && <Check className="size-3.5" />}</span><Pill color={o.color}>{o.valor}</Pill>
            </button>
            <button aria-label={`Color de ${o.valor}`} aria-expanded={pintando === o.valor} className="rounded-xs p-1 text-text-muted opacity-0 hover:text-text group-hover:opacity-100 focus:opacity-100"
              onClick={() => setPintando(pintando === o.valor ? null : o.valor)}>
              <Palette className="size-3.5" />
            </button>
            <button aria-label={`Borrar opción ${o.valor}`} className="rounded-xs p-1 text-text-muted opacity-0 hover:text-danger group-hover:opacity-100 focus:opacity-100"
              onClick={() => { if (confirm(`¿Borrar la opción «${o.valor}»? Se quitará de todos los registros.`)) borrarOpcion(baseId, def.clave, o.valor); }}>
              <Trash2 className="size-3.5" />
            </button>
            {pintando === o.valor && (
              <div role="radiogroup" aria-label={`Color de ${o.valor}`} className="flex w-full flex-wrap gap-1 pb-1.5 pl-6">
                {PILL_COLORS.map((c) => (
                  <button key={c} role="radio" aria-checked={o.color === c} aria-label={NOMBRE_COLOR[c]} title={NOMBRE_COLOR[c]}
                    onClick={() => { colorearOpcion(baseId, def.clave, o.valor, c); setPintando(null); }}
                    className={cn('size-5 rounded-xs border border-border', muestraCls[c], o.color === c && 'ring-2 ring-accent ring-offset-1')} />
                ))}
              </div>
            )}
          </li>
        ))}
        {q.trim() && !exacta && <li><button className="h-7 w-full rounded-sm px-2 text-left text-sm text-text-muted hover:bg-surface-hover" onClick={crear}>+ Crear «{q.trim()}»</button></li>}
        {!ops.length && !q.trim() && <li className="px-2 py-2 text-sm text-text-muted">Escribe para crear la primera opción.</li>}
      </ul>
    </div>
  );
}

function EditorTexto({ def, p, cerrar }: { def: DefProp; p: Pagina; cerrar: () => void }) {
  const v = p.propiedades[def.clave];
  const [t, setT] = useState(v === undefined ? '' : String(v));
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.select(); }, []);
  const [error, setError] = useState('');
  const guardar = async () => {
    if (def.tipo === 'numero') {
      if (t.trim() === '') { await setValor(p.id, def.clave, undefined); return cerrar(); }
      const n = parseFloat(t.replace(',', '.'));
      if (!Number.isFinite(n)) return setError('Escribe un número');
      await setValor(p.id, def.clave, n);
    } else if (def.tipo === 'url' && t.trim() && !/^https?:\/\//.test(t.trim())) {
      await setValor(p.id, def.clave, 'https://' + t.trim());
    } else await setValor(p.id, def.clave, t.trim());
    cerrar();
  };
  return (
    <div className="w-64">
      <input ref={ref} value={t} inputMode={def.tipo === 'numero' ? 'decimal' : undefined} aria-label={def.nombre} aria-invalid={!!error}
        onChange={(e) => { setT(e.target.value); setError(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); guardar(); } }} onBlur={guardar}
        className={cn('h-8 w-full rounded-sm border bg-bg px-2 text-sm outline-none', error ? 'border-danger' : 'border-border-input focus:border-accent')} />
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}

/** Celda interactiva: muestra el valor y abre el editor adecuado. La casilla se alterna directamente. */
export function Celda({ baseId, def, p, className, align, enTabla }: { baseId: string; def: DefProp; p: Pagina; className?: string; align?: 'start' | 'end'; enTabla?: boolean }) {
  const [open, setOpen] = useState(false);
  const v = p.propiedades[def.clave];
  if (def.tipo === 'casilla') {
    return <div className={cn('flex min-h-8 items-center px-2', className)}><Checkbox checked={!!v} onCheckedChange={(c) => setValor(p.id, def.clave, !!c || undefined)} aria-label={`${def.nombre} de ${p.titulo || 'Sin título'}`} /></div>;
  }
  let editor: ReactNode;
  if (def.tipo === 'seleccion' || def.tipo === 'multiseleccion') editor = <EditorOpciones baseId={baseId} def={def} p={p} cerrar={() => setOpen(false)} />;
  else if (def.tipo === 'fecha') editor = (
    <div>
      <DatePicker value={typeof v === 'string' ? v : undefined} onChange={async (d) => { await setValor(p.id, def.clave, d); setOpen(false); }} />
      {v !== undefined && <button className="mt-2 flex h-7 w-full items-center justify-center gap-1 rounded-sm text-sm text-text-muted hover:bg-surface-hover" onClick={async () => { await setValor(p.id, def.clave, undefined); setOpen(false); }}><X className="size-3.5" />Quitar fecha</button>}
    </div>
  );
  else editor = <EditorTexto def={def} p={p} cerrar={() => setOpen(false)} />;
  return (
    <PopoverP.Root open={open} onOpenChange={setOpen}>
      <PopoverP.Trigger asChild>
        <button className={cn('relative flex min-h-8 w-full min-w-0 items-center px-2 text-left text-sm hover:bg-surface-hover focus-visible:outline-offset-[-2px]', def.tipo === 'numero' && enTabla && 'justify-end', className)}
>
          <span className="sr-only">{def.nombre}: </span>
          <ValorVista def={def} v={v} />
        </button>
      </PopoverP.Trigger>
      <PopoverP.Portal>
        <PopoverP.Content align={align ?? 'start'} sideOffset={2} className="anim-pop z-50 rounded-lg border border-border bg-bg p-2 shadow-pop" onClick={(e) => e.stopPropagation()}>
          {editor}
        </PopoverP.Content>
      </PopoverP.Portal>
    </PopoverP.Root>
  );
}
