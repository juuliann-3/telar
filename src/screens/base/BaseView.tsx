// S11-S14, S16: vista de una base de datos (tabla, tablero, calendario, lista, galería), filtros, orden y esquema.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useLiveQuery } from 'dexie-react-hooks';
import * as PopoverP from '@radix-ui/react-popover';
import {
  ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, Eye, EyeOff, FileStack, Filter, GripVertical, Layers, MoreHorizontal, Palette, Plus, Trash2, X, CalendarDays,
} from 'lucide-react';
import { db, type Pagina } from '../../data/db';
import {
  OPS, TITULO, NOMBRE_TIPO, NOMBRE_VISTA, agrupar, anadirPropiedad, anadirVista, borrarPropiedad, borrarVista, cambiarTipo, colorFila, colorOpcion, consultar,
  crearRegistro, editarVista, guardarDef, registros, esConsulta, ponerOrigen, propiedadesSugeridas, anadirSugeridas, NOMBRE_TIPO as NT, type Origen, renombrarPropiedad, setValor, resumir, resumenesPara, NOMBRE_RESUMEN, type TipoResumen, type DefProp, type Filtro, type TipoProp, type TipoVista, type Vista,
} from '../../data/bases';
import { Button, IconButton, Pill, filaCls, type PillColor } from '../../ui/base';
import { ContextMenu, Menu, useToast } from '../../ui/overlays';
import { EmptyState } from '../../ui/db';
import { cn } from '../../ui/cn';
import { AgendaMes, CabeceraMes, MesGrid, SemanaGrid, useMes } from '../../ui/MesGrid';
import { fragmento } from '../../data/text';
import { iconoTipo, iconoVista } from './iconos';
import { Celda, ValorVista } from './Celda';
import { RegistroPanel } from './Registro';

const Pop = ({ trigger, children, align = 'start', className }: { trigger: ReactNode; children: ReactNode; align?: 'start' | 'end'; className?: string }) => (
  <PopoverP.Root>
    <PopoverP.Trigger asChild>{trigger}</PopoverP.Trigger>
    <PopoverP.Portal><PopoverP.Content align={align} sideOffset={4} className={cn('anim-pop z-50 rounded-lg border border-border bg-bg p-2 text-sm shadow-pop', className)}>{children}</PopoverP.Content></PopoverP.Portal>
  </PopoverP.Root>
);
const sel = 'h-8 rounded-sm border border-border-input bg-bg px-2 text-sm';

/* ---------------- barra de herramientas ---------------- */
function Filtros({ base, vista, props }: { base: Pagina; vista: Vista; props: DefProp[] }) {
  const todas: { clave: string; nombre: string; tipo: TipoProp }[] = [{ clave: TITULO, nombre: 'Título', tipo: 'texto' }, ...props];
  const set = (filtros: Filtro[]) => editarVista(base.id, vista.id, { filtros });
  return (
    <Pop className="w-[min(460px,92vw)]" trigger={
      <Button size="sm" variant={vista.filtros.length ? 'secondary' : 'ghost'} icon={<Filter className="size-3.5" />} className={vista.filtros.length ? 'border-accent bg-accent-soft text-accent' : ''}>
        Filtrar{vista.filtros.length ? ` (${vista.filtros.length})` : ''}
      </Button>
    }>
      <div className="flex flex-col gap-2">
        {!vista.filtros.length && <p className="px-1 text-text-muted">Sin filtros: se ven todos los registros.</p>}
        {vista.filtros.map((f, i) => {
          const def = todas.find((p) => p.clave === f.clave);
          const ops = OPS[def?.tipo ?? 'texto'];
          const op = ops.find((o) => o.op === f.op);
          const upd = (c: Partial<Filtro>) => set(vista.filtros.map((x, j) => (j === i ? { ...x, ...c } : x)));
          const propDef = props.find((p) => p.clave === f.clave);
          return (
            <div key={i} className="flex flex-wrap items-center gap-1">
              <select aria-label="Propiedad" className={sel} value={f.clave} onChange={(e) => { const t = todas.find((p) => p.clave === e.target.value)!; upd({ clave: t.clave, op: OPS[t.tipo][0].op, valor: undefined }); }}>
                {todas.map((p) => <option key={p.clave} value={p.clave}>{p.nombre}</option>)}
              </select>
              <select aria-label="Condición" className={sel} value={f.op} onChange={(e) => upd({ op: e.target.value as Filtro['op'] })}>
                {ops.map((o) => <option key={o.op} value={o.op}>{o.label}</option>)}
              </select>
              {!op?.sinValor && (
                def?.tipo === 'seleccion' || def?.tipo === 'multiseleccion' ? (
                  <select aria-label="Valor" className={sel} value={String(f.valor ?? '')} onChange={(e) => upd({ valor: e.target.value })}>
                    <option value="">—</option>{(propDef?.opciones ?? []).map((o) => <option key={o.valor}>{o.valor}</option>)}
                  </select>
                ) : def?.tipo === 'casilla' ? (
                  <select aria-label="Valor" className={sel} value={f.valor ? '1' : ''} onChange={(e) => upd({ valor: !!e.target.value })}><option value="1">marcada</option><option value="">sin marcar</option></select>
                ) : (
                  <input aria-label="Valor" type={def?.tipo === 'fecha' ? 'date' : def?.tipo === 'numero' ? 'number' : 'text'} className={cn(sel, 'w-36')} defaultValue={String(f.valor ?? '')}
                    onBlur={(e) => upd({ valor: def?.tipo === 'numero' ? Number(e.target.value) : e.target.value })} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
                )
              )}
              <IconButton size="sm" label="Quitar filtro" onClick={() => set(vista.filtros.filter((_, j) => j !== i))}><X /></IconButton>
            </div>
          );
        })}
        <div className="flex gap-2">
          <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => set([...vista.filtros, { clave: props[0]?.clave ?? TITULO, op: OPS[props[0]?.tipo ?? 'texto'][0].op }])}>Añadir filtro</Button>
          {vista.filtros.length > 0 && <Button size="sm" variant="ghost" onClick={() => set([])}>Quitar todos</Button>}
        </div>
      </div>
    </Pop>
  );
}

function Ordenar({ base, vista, props }: { base: Pagina; vista: Vista; props: DefProp[] }) {
  const todas = [{ clave: TITULO, nombre: 'Título' }, ...props];
  const set = (orden: Vista['orden']) => editarVista(base.id, vista.id, { orden });
  return (
    <Pop className="w-[min(380px,92vw)]" trigger={<Button size="sm" variant="ghost" icon={<ArrowUpDown className="size-3.5" />}>Ordenar{vista.orden.length ? ` (${vista.orden.length})` : ''}</Button>}>
      <div className="flex flex-col gap-2">
        {!vista.orden.length && <p className="px-1 text-text-muted">En el orden en que se crearon.</p>}
        {vista.orden.map((o, i) => (
          <div key={i} className="flex items-center gap-1">
            <select aria-label="Propiedad" className={cn(sel, 'flex-1')} value={o.clave} onChange={(e) => set(vista.orden.map((x, j) => (j === i ? { ...x, clave: e.target.value } : x)))}>
              {todas.map((p) => <option key={p.clave} value={p.clave}>{p.nombre}</option>)}
            </select>
            <select aria-label="Dirección" className={sel} value={o.dir} onChange={(e) => set(vista.orden.map((x, j) => (j === i ? { ...x, dir: e.target.value as 'asc' | 'desc' } : x)))}>
              <option value="asc">Ascendente</option><option value="desc">Descendente</option>
            </select>
            <IconButton size="sm" label="Quitar orden" onClick={() => set(vista.orden.filter((_, j) => j !== i))}><X /></IconButton>
          </div>
        ))}
        <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => set([...vista.orden, { clave: TITULO, dir: 'asc' }])}>Añadir orden</Button>
      </div>
    </Pop>
  );
}

/** Frase que explica qué páginas muestra una base-consulta. */
export function describirOrigen(o: Origen, tituloDentro?: string): string {
  const partes: string[] = [];
  if (o.etiqueta?.trim()) partes.push(`tienen la etiqueta #${o.etiqueta.trim().replace(/^#/, '')}`);
  if (o.dentroDe) partes.push(`están dentro de «${tituloDentro || 'una página'}»`);
  if (o.conPropiedad?.trim()) partes.push(`tienen la propiedad «${o.conPropiedad.trim()}»`);
  return partes.length ? `Muestra las páginas que ${partes.join(' y ')}.` : 'Muestra todas las páginas del espacio.';
}

/** «Qué páginas muestra»: sus subpáginas o una consulta sobre todo el espacio. */
function OrigenBase({ base, regs }: { base: Pagina; regs: Pagina[] }) {
  const def = base.base!;
  const o = def.origen;
  const paginas = useLiveQuery(async () => (await db.paginas.where('espacioId').equals(base.espacioId).toArray()).filter((p) => !p.enPapeleraEn && !p.base && !p.esPlantilla && !p.fechaDiaria).sort((a, b) => a.titulo.localeCompare(b.titulo, 'es')), [base.espacioId]) ?? [];
  const cambiar = (c: Partial<Origen>) => ponerOrigen(base.id, { tipo: 'consulta', ...(o ?? {}), ...c });
  const sugeridas = esConsulta(def) ? propiedadesSugeridas(def, regs) : [];
  return (
    <fieldset className="flex flex-col gap-1.5 rounded-md border border-border p-2 text-xs">
      <legend className="px-1 text-text-muted">Qué páginas muestra</legend>
      <label className="flex items-center gap-2 text-sm"><input type="radio" name={`origen-${base.id}`} checked={!o} onChange={() => ponerOrigen(base.id, undefined)} className="accent-(--accent)" /> Sus subpáginas</label>
      <label className="flex items-center gap-2 text-sm"><input type="radio" name={`origen-${base.id}`} checked={!!o} onChange={() => cambiar({})} className="accent-(--accent)" /> Páginas de todo el espacio que…</label>
      {o && (
        <div className="flex flex-col gap-1.5 pl-5">
          <label className="flex flex-col gap-0.5 text-text-muted">tengan la etiqueta
            <input className={cn(sel, 'text-text')} placeholder="#proyecto" defaultValue={o.etiqueta ?? ''} key={'e' + (o.etiqueta ?? '')} onBlur={(e) => cambiar({ etiqueta: e.target.value.trim().replace(/^#/, '') || undefined })} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
          </label>
          <label className="flex flex-col gap-0.5 text-text-muted">estén dentro de
            <select className={cn(sel, 'text-text')} value={o.dentroDe ?? ''} onChange={(e) => cambiar({ dentroDe: e.target.value || undefined })}>
              <option value="">cualquier sitio</option>{paginas.map((p) => <option key={p.id} value={p.id}>{p.titulo || 'Sin título'}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-0.5 text-text-muted">tengan la propiedad
            <input className={cn(sel, 'text-text')} placeholder="estado" defaultValue={o.conPropiedad ?? ''} key={'p' + (o.conPropiedad ?? '')} onBlur={(e) => cambiar({ conPropiedad: e.target.value.trim() || undefined })} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
          </label>
          <p className="text-text-muted">{regs.length} página{regs.length === 1 ? '' : 's'}. Las condiciones se suman.</p>
          {sugeridas.length > 0 && (
            <Button size="sm" onClick={() => anadirSugeridas(base.id, sugeridas, regs)}>Añadir sus propiedades como columnas ({sugeridas.map((s) => `${s.clave}: ${NT[s.tipo].toLowerCase()}`).join(', ')})</Button>
          )}
        </div>
      )}
    </fieldset>
  );
}

function OpcionesVista({ base, vista, props, plantillas, regs }: { base: Pagina; vista: Vista; props: DefProp[]; plantillas: Pagina[]; regs: Pagina[] }) {
  const visibles = vista.visibles ?? props.map((p) => p.clave);
  const alternar = (k: string) => editarVista(base.id, vista.id, { visibles: visibles.includes(k) ? visibles.filter((x) => x !== k) : [...visibles, k] });
  return (
    <Pop align="end" className="w-72" trigger={<IconButton label="Opciones de la vista"><MoreHorizontal /></IconButton>}>
      <div className="flex max-h-[70vh] flex-col gap-3 overflow-y-auto">
        <OrigenBase base={base} regs={regs} />
        <label className="flex flex-col gap-1 text-xs text-text-muted">Nombre de la vista
          <input className={cn(sel, 'text-text')} defaultValue={vista.nombre} key={vista.nombre} onBlur={(e) => e.target.value.trim() && editarVista(base.id, vista.id, { nombre: e.target.value.trim() })} />
        </label>
        {vista.tipo === 'tabla' && (
          <label className="flex flex-col gap-1 text-xs text-text-muted"><span className="flex items-center gap-1"><Layers className="size-3.5" /> Agrupar filas por</span>
            <select className={cn(sel, 'text-text')} value={vista.agruparPor ?? ''} onChange={(e) => editarVista(base.id, vista.id, { agruparPor: e.target.value || undefined, plegados: [] })}>
              <option value="">Sin agrupar</option>{props.filter((p) => ['seleccion', 'multiseleccion', 'casilla', 'texto'].includes(p.tipo)).map((p) => <option key={p.clave} value={p.clave}>{p.nombre}</option>)}
            </select>
          </label>
        )}
        {vista.tipo === 'tablero' && (
          <label className="flex flex-col gap-1 text-xs text-text-muted"><span className="flex items-center gap-1"><Layers className="size-3.5" /> Columnas según</span>
            <select className={cn(sel, 'text-text')} value={vista.agruparPor ?? ''} onChange={(e) => editarVista(base.id, vista.id, { agruparPor: e.target.value || undefined })}>
              <option value="">—</option>{props.filter((p) => p.tipo === 'seleccion').map((p) => <option key={p.clave} value={p.clave}>{p.nombre}</option>)}
            </select>
          </label>
        )}
        {vista.tipo === 'calendario' && (
          <label className="flex flex-col gap-1 text-xs text-text-muted"><span className="flex items-center gap-1"><CalendarDays className="size-3.5" /> Fecha que se usa</span>
            <select className={cn(sel, 'text-text')} value={vista.propiedadFecha ?? ''} onChange={(e) => editarVista(base.id, vista.id, { propiedadFecha: e.target.value || undefined })}>
              <option value="">—</option>{props.filter((p) => p.tipo === 'fecha').map((p) => <option key={p.clave} value={p.clave}>{p.nombre}</option>)}
            </select>
          </label>
        )}
        {vista.tipo !== 'calendario' && (
          <label className="flex flex-col gap-1 text-xs text-text-muted"><span className="flex items-center gap-1"><Palette className="size-3.5" /> Color de {vista.tipo === 'tabla' || vista.tipo === 'lista' ? 'las filas' : 'las tarjetas'}</span>
            <select className={cn(sel, 'text-text')} value={vista.colorFilas ?? ''} onChange={(e) => editarVista(base.id, vista.id, { colorFilas: e.target.value || undefined })}>
              <option value="">Sin color</option>{props.filter((p) => p.tipo === 'seleccion' || p.tipo === 'multiseleccion').map((p) => <option key={p.clave} value={p.clave}>Según {p.nombre}</option>)}
            </select>
          </label>
        )}
        <div>
          <p className="mb-1 text-xs text-text-muted">Propiedades visibles</p>
          {props.map((p) => (
            <button key={p.clave} onClick={() => alternar(p.clave)} className="flex h-7 w-full items-center gap-2 rounded-sm px-1 text-left hover:bg-surface-hover [&_svg]:size-4">
              {visibles.includes(p.clave) ? <Eye /> : <EyeOff className="text-text-muted" />}<span className={cn('flex-1 truncate', !visibles.includes(p.clave) && 'text-text-muted')}>{p.nombre}</span>
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1 text-xs text-text-muted"><span className="flex items-center gap-1"><FileStack className="size-3.5" /> Plantilla para registros nuevos</span>
          <select className={cn(sel, 'text-text')} value={base.base?.plantilla ?? ''} onChange={(e) => guardarDef(base.id, (d) => ({ ...d, plantilla: e.target.value || undefined }))}>
            <option value="">Ninguna</option>{plantillas.map((t) => <option key={t.id} value={t.id}>{t.titulo}</option>)}
          </select>
        </label>
        {(base.base?.vistas.length ?? 0) > 1 && <Button size="sm" variant="ghost" className="text-danger" icon={<Trash2 className="size-3.5" />} onClick={() => borrarVista(base.id, vista.id)}>Borrar esta vista</Button>}
      </div>
    </Pop>
  );
}

/* ---------------- cabecera de columna (S16) ---------------- */
function CabeceraColumna({ base, def }: { base: Pagina; def: DefProp }) {
  const [nombre, setNombre] = useState(def.nombre);
  useEffect(() => setNombre(def.nombre), [def.nombre]);
  const vista = base.base!.vistas[0];
  return (
    <Pop className="w-60" trigger={
      <button className="flex h-8 w-full items-center gap-1.5 px-2 text-left font-normal text-text-muted hover:bg-surface-hover [&_svg]:size-3.5" aria-label={`Columna ${def.nombre}: opciones`}>
        {iconoTipo[def.tipo]}<span className="truncate">{def.nombre}</span>
      </button>
    }>
      <div className="flex flex-col gap-1">
        <input aria-label="Nombre de la propiedad" className={sel} value={nombre} onChange={(e) => setNombre(e.target.value)} onBlur={() => renombrarPropiedad(base.id, def.clave, nombre)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
        <p className="mt-1 px-1 text-xs text-text-muted">Tipo</p>
        {(Object.keys(NOMBRE_TIPO) as TipoProp[]).filter((t) => t !== 'relacion' || def.tipo === 'relacion').map((t) => (
          <button key={t} onClick={() => t !== def.tipo && cambiarTipo(base.id, def.clave, t)} className={cn('flex h-7 items-center gap-2 rounded-sm px-1 text-left hover:bg-surface-hover [&_svg]:size-4', t === def.tipo && 'bg-surface-active')}>
            {iconoTipo[t]}{NOMBRE_TIPO[t]}
          </button>
        ))}
        <hr className="my-1 border-border" />
        <button className="flex h-7 items-center gap-2 rounded-sm px-1 hover:bg-surface-hover [&_svg]:size-4" onClick={() => editarVista(base.id, vista.id, { orden: [{ clave: def.clave, dir: 'asc' }] })}><ArrowUp />Ordenar ascendente</button>
        <button className="flex h-7 items-center gap-2 rounded-sm px-1 hover:bg-surface-hover [&_svg]:size-4" onClick={() => editarVista(base.id, vista.id, { orden: [{ clave: def.clave, dir: 'desc' }] })}><ArrowDown />Ordenar descendente</button>
        <button className="flex h-7 items-center gap-2 rounded-sm px-1 text-danger hover:bg-surface-hover [&_svg]:size-4" onClick={() => { if (confirm(`¿Borrar la propiedad «${def.nombre}» y sus valores en todos los registros?`)) borrarPropiedad(base.id, def.clave); }}><Trash2 />Borrar propiedad</button>
      </div>
    </Pop>
  );
}

function NuevaPropiedad({ base, onCreada }: { base: Pagina; onCreada?: (k: string) => void }) {
  const [nombre, setNombre] = useState('');
  const [eligiendoBase, setEligiendoBase] = useState(false);
  const bases = useLiveQuery(async () => (eligiendoBase ? (await db.paginas.where('espacioId').equals(base.espacioId).toArray()).filter((p) => p.base && !p.enPapeleraEn) : []), [eligiendoBase, base.espacioId]) ?? [];
  const crear = async (t: TipoProp, baseDestino?: string) => {
    const destino = bases.find((b) => b.id === baseDestino);
    const k = await anadirPropiedad(base.id, nombre || (destino ? destino.titulo : NOMBRE_TIPO[t]), t, { baseDestino });
    setNombre(''); setEligiendoBase(false); onCreada?.(k);
  };
  return (
    <Pop align="end" className="w-60" trigger={<IconButton label="Añadir propiedad"><Plus /></IconButton>}>
      <input autoFocus aria-label="Nombre de la nueva propiedad" placeholder="Nombre" className={cn(sel, 'mb-2 w-full')} value={nombre} onChange={(e) => setNombre(e.target.value)} />
      {eligiendoBase ? (
        <>
          <p className="mb-1 px-1 text-xs text-text-muted">¿Con qué base se relaciona?</p>
          {bases.map((b) => (
            <button key={b.id} onClick={() => crear('relacion', b.id)} className="flex h-7 w-full items-center gap-2 rounded-sm px-1 text-left hover:bg-surface-hover">
              <span className="w-4 text-center">{b.icono ?? '🗃️'}</span><span className="truncate">{b.titulo || 'Sin título'}{b.id === base.id ? ' (esta misma)' : ''}</span>
            </button>
          ))}
          <button onClick={() => setEligiendoBase(false)} className="mt-1 h-7 w-full rounded-sm px-1 text-left text-xs text-text-muted hover:bg-surface-hover">← Volver a los tipos</button>
        </>
      ) : (
        <>
          <p className="mb-1 px-1 text-xs text-text-muted">Elige el tipo para crearla</p>
          {(Object.keys(NOMBRE_TIPO) as TipoProp[]).map((t) => (
            <button key={t} onClick={() => (t === 'relacion' ? setEligiendoBase(true) : crear(t))}
              className="flex h-7 w-full items-center gap-2 rounded-sm px-1 text-left hover:bg-surface-hover [&_svg]:size-4">{iconoTipo[t]}{NOMBRE_TIPO[t]}{t === 'relacion' && <span className="ml-auto text-xs text-text-muted">…</span>}</button>
          ))}
        </>
      )}
    </Pop>
  );
}

/* ---------------- vistas ---------------- */
interface VP { base: Pagina; vista: Vista; props: DefProp[]; regs: Pagina[]; abrir: (id: string) => void; nuevo: (vals?: Record<string, unknown>) => void }
const visiblesDe = (v: Vista, props: DefProp[]) => props.filter((p) => (v.visibles ?? props.map((x) => x.clave)).includes(p.clave));

function CeldaResumen({ base, vista, def, clave, regs }: { base: Pagina; vista: Vista; def?: DefProp; clave: string; regs: Pagina[] }) {
  // el título muestra el recuento salvo que se quite
  const tipo = vista.resumenes?.[clave] ?? (clave === TITULO && !(vista.resumenes && TITULO in vista.resumenes) ? 'recuento' : undefined);
  const opciones = resumenesPara(clave === TITULO ? 'titulo' : def?.tipo ?? 'texto');
  const set = (t: TipoResumen | undefined) => { const r = { ...(vista.resumenes ?? {}) } as Record<string, TipoResumen>; if (t) r[clave] = t; else delete r[clave]; editarVista(base.id, vista.id, { resumenes: r }); };
  return (
    <Pop className="w-48" trigger={
      <button className={cn('relative flex h-8 w-full items-center gap-1 px-2 text-xs', def?.tipo === 'numero' && 'justify-end', tipo ? 'text-text' : 'text-text-muted opacity-0 hover:opacity-100 focus:opacity-100 group-hover/pie:opacity-100')}
        aria-label={tipo ? undefined : `Calcular resumen de ${def?.nombre ?? 'Título'}`}>
        {tipo ? <><span className="text-text-muted">{NOMBRE_RESUMEN[tipo]}<span className="sr-only"> de {def?.nombre ?? 'Título'}:</span></span> <span className="font-medium tabular-nums">{resumir(def, clave, tipo, regs)}</span></> : 'Calcular'}
      </button>
    }>
      <div className="flex flex-col">
        {opciones.map((o) => <button key={o} onClick={() => set(o)} className={cn('h-7 rounded-sm px-2 text-left hover:bg-surface-hover', tipo === o && 'bg-surface-active')}>{NOMBRE_RESUMEN[o]}</button>)}
        {tipo && <button onClick={() => set(undefined)} className="h-7 rounded-sm px-2 text-left text-text-muted hover:bg-surface-hover">Ninguno</button>}
      </div>
    </Pop>
  );
}

/** F1: en tablero, lista y galería se dibujan las primeras N y un botón para ver más. */
export const PASO_TARJETAS = 60;
function MostrarMas({ total, visibles, onMas }: { total: number; visibles: number; onMas: () => void }) {
  if (visibles >= total) return null;
  return <button onClick={onMas} className="flex h-8 w-full items-center justify-center rounded-sm text-sm text-text-muted hover:bg-surface-hover">Mostrar {Math.min(PASO_TARJETAS, total - visibles)} más ({total - visibles} ocultos)</button>;
}

/** F1: a partir de este número de filas, la tabla solo dibuja las que se ven. */
export const VIRTUAL_DESDE = 120;
const ALTO_FILA = 33;
type ItemTabla = { k: 'g'; g: { valor: string | null; registros: Pagina[] }; clave: string; plegado: boolean } | { k: 'r'; r: Pagina } | { k: 'n'; g: { valor: string | null; registros: Pagina[] } };

/** Primer antepasado que hace scroll (el <main> de la página, o el del panel). */
function padreScroll(el: HTMLElement | null): HTMLElement | null {
  // ojo: overflow-x:auto hace que overflow-y calcule «auto» aunque no haga scroll vertical; por eso se exige que desborde de verdad
  for (let n = el?.parentElement; n; n = n.parentElement) { const o = getComputedStyle(n).overflowY; if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n; }
  return el?.closest('main') ?? null;
}

function Tabla({ base, vista, props, regs, abrir, nuevo }: VP) {
  const cols = visiblesDe(vista, props);
  const filaDe = (r: Pagina) => { const c = colorFila(base.base!, vista, r); return c && filaCls[c]; };
  const propGrupo = props.find((p) => p.clave === vista.agruparPor);
  const plegados = new Set(vista.plegados ?? []);
  const alternar = (k: string) => editarVista(base.id, vista.id, { plegados: plegados.has(k) ? [...plegados].filter((x) => x !== k) : [...plegados, k] });
  const items = useMemo<ItemTabla[]>(() => {
    const grupos = propGrupo ? agrupar(base.base!, propGrupo.clave, regs).filter((g) => g.registros.length || g.valor !== null) : [{ valor: null as string | null, registros: regs }];
    const out: ItemTabla[] = [];
    for (const g of grupos) {
      const clave = g.valor ?? '__sin';
      const plegado = !!propGrupo && plegados.has(clave);
      if (propGrupo) out.push({ k: 'g', g, clave, plegado });
      if (!plegado) { for (const r of g.registros) out.push({ k: 'r', r }); out.push({ k: 'n', g }); }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regs, propGrupo, base.base, vista.plegados]);
  const virtual = items.length >= VIRTUAL_DESDE;
  const tablaRef = useRef<HTMLTableElement>(null);
  const [scrollEl, setScrollEl] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => { if (virtual) setScrollEl(padreScroll(tablaRef.current)); }, [virtual]);
  const margen = virtual && scrollEl && tablaRef.current ? tablaRef.current.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top + scrollEl.scrollTop + ALTO_FILA : 0;
  const v = useVirtualizer({ count: virtual ? items.length : 0, getScrollElement: () => scrollEl, estimateSize: () => ALTO_FILA, overscan: 12, scrollMargin: margen, getItemKey: (i) => { const it = items[i]; return it.k === 'r' ? it.r.id : it.k === 'g' ? 'g:' + it.clave : 'n:' + (it.g.valor ?? '__sin'); } });

  const nuevaFila = (g: { valor: string | null }) => nuevo(propGrupo && g.valor !== null ? { [propGrupo.clave]: propGrupo.tipo === 'multiseleccion' ? [g.valor] : propGrupo.tipo === 'casilla' ? true : g.valor } : {});
  const pintar = (it: ItemTabla, extra?: { ref?: (el: Element | null) => void; index?: number; fila?: number }) => {
    const dataIndex = extra?.index;
    const ri = extra?.fila; // aria-rowindex en modo virtual: el lector de pantalla sabe en qué fila está de cuántas
    if (it.k === 'g') {
      const g = it.g;
      return (
        <tr key={'g:' + it.clave} ref={extra?.ref} data-index={dataIndex} aria-rowindex={ri} className="border-b border-border bg-surface/60">
          <th scope="rowgroup" colSpan={cols.length + 2} className="p-0 text-left font-normal">
            <button onClick={() => alternar(it.clave)} aria-expanded={!it.plegado} className="flex h-9 w-full items-center gap-2 px-2 hover:bg-surface-hover">
              <ChevronRight className={cn('size-4 text-text-muted transition-transform', !it.plegado && 'rotate-90')} />
              {g.valor === null ? <span className="text-text-muted">Sin {propGrupo!.nombre.toLowerCase()}</span>
                : propGrupo!.tipo === 'seleccion' || propGrupo!.tipo === 'multiseleccion' ? <Pill color={colorOpcion(propGrupo, g.valor)}>{g.valor}</Pill>
                : propGrupo!.tipo === 'casilla' ? <span>Marcadas</span> : <span>{g.valor}</span>}
              <span className="text-xs text-text-muted">{g.registros.length}</span>
            </button>
          </th>
        </tr>
      );
    }
    if (it.k === 'n') {
      return (
        <tr key={'n:' + (it.g.valor ?? '__sin')} ref={extra?.ref} data-index={dataIndex} aria-rowindex={ri}><td colSpan={cols.length + 2} className="p-0"><button onClick={() => nuevaFila(it.g)} className="flex h-8 w-full items-center gap-1.5 px-2 text-left text-text-muted hover:bg-surface-hover"><Plus className="size-3.5" /> Nueva fila</button></td></tr>
      );
    }
    const r = it.r;
    return (
      <ContextMenu key={r.id} items={[{ label: 'Abrir', onSelect: () => abrir(r.id) }, { separator: true }, { label: 'Mover a la papelera', danger: true, icon: <Trash2 />, onSelect: () => import('../../data/repo').then((m) => m.aPapelera(r.id)) }]}>
        <tr ref={extra?.ref} data-index={dataIndex} aria-rowindex={ri} className={cn('group border-b border-border hover:bg-surface/60', filaDe(r))}>
          <td className="max-w-80 border-r border-border p-0">
            <button onClick={() => abrir(r.id)} className="flex min-h-8 w-full items-center gap-1.5 px-2 text-left font-medium hover:underline" aria-label={`Abrir ${r.titulo || 'Sin título'}`}>
              {r.icono && <span>{r.icono}</span>}<span className={cn('truncate', !r.titulo && 'italic text-text-muted')}>{r.titulo || 'Sin título'}</span>
            </button>
          </td>
          {cols.map((c) => <td key={c.clave} className="max-w-72 border-r border-border p-0"><Celda baseId={base.id} def={c} p={r} enTabla /></td>)}
          <td />
        </tr>
      </ContextMenu>
    );
  };

  let cuerpo: ReactNode;
  if (!virtual) {
    // pocas filas: tbody por grupo (mejor semántica)
    const bloques: ItemTabla[][] = [];
    for (const it of items) { if (it.k === 'g' || !bloques.length) bloques.push([]); bloques[bloques.length - 1].push(it); }
    cuerpo = bloques.map((b, i) => <tbody key={b[0]?.k === 'g' ? 'tb:' + (b[0] as { clave: string }).clave : 'tb' + i}>{b.map((it) => pintar(it))}</tbody>);
  } else {
    const vis = v.getVirtualItems();
    const arriba = vis.length ? vis[0].start - v.options.scrollMargin : 0;
    const abajo = vis.length ? v.getTotalSize() - (vis[vis.length - 1].end - v.options.scrollMargin) : 0;
    cuerpo = (
      <tbody>
        {arriba > 0 && <tr aria-hidden style={{ height: arriba }}><td colSpan={cols.length + 2} /></tr>}
        {vis.map((x) => pintar(items[x.index], { ref: v.measureElement, index: x.index, fila: x.index + 2 }))}
        {abajo > 0 && <tr aria-hidden style={{ height: abajo }}><td colSpan={cols.length + 2} /></tr>}
      </tbody>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table ref={tablaRef} className="w-full min-w-max border-collapse text-sm" aria-rowcount={virtual ? items.length + 2 : undefined}>
        <thead className={cn(virtual && 'sticky top-0 z-10 bg-bg')}>
          <tr className="border-y border-border" aria-rowindex={virtual ? 1 : undefined}>
            <th scope="col" className="min-w-56 border-r border-border p-0 text-left font-normal"><span className="flex h-8 items-center gap-1.5 px-2 text-text-muted"><span className="text-xs font-semibold">Aa</span> Título</span></th>
            {cols.map((c) => <th scope="col" key={c.clave} className="min-w-36 border-r border-border p-0 text-left"><CabeceraColumna base={base} def={c} /></th>)}
            <th scope="col" className="w-10 p-0"><NuevaPropiedad base={base} /></th>
          </tr>
        </thead>
        {cuerpo}
        <tfoot>
          <tr className="group/pie border-t border-border" aria-rowindex={virtual ? items.length + 2 : undefined}>
            <td className="border-r border-border p-0"><CeldaResumen base={base} vista={vista} clave={TITULO} regs={regs} /></td>
            {cols.map((c) => <td key={c.clave} className="border-r border-border p-0"><CeldaResumen base={base} vista={vista} def={c} clave={c.clave} regs={regs} /></td>)}
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function Tarjeta({ base, r, cols, abrir, draggable, onDragStart, onDragEnd, arrastrando, color }: { base: Pagina; r: Pagina; cols: DefProp[]; abrir: (id: string) => void; draggable?: boolean; onDragStart?: () => void; onDragEnd?: () => void; arrastrando?: boolean; color?: PillColor }) {
  void base;
  const con = cols.filter((c) => r.propiedades[c.clave] !== undefined && c.tipo !== 'texto');
  return (
    <button draggable={draggable} onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', r.titulo); onDragStart?.(); }} onDragEnd={onDragEnd}
      onClick={() => abrir(r.id)} className={cn('group relative flex w-full flex-col items-start gap-1.5 rounded-md bg-bg p-2.5 text-left text-sm shadow-card hover:bg-surface', draggable && 'cursor-grab', arrastrando && 'opacity-40', color && filaCls[color])}>
      <span className="flex w-full items-start gap-1">
        {draggable && <GripVertical className="absolute right-1.5 top-2.5 size-3.5 text-text-muted opacity-0 group-hover:opacity-100" aria-hidden />}
        <span className={cn('min-w-0 flex-1 break-words font-medium', !r.titulo && 'italic text-text-muted')}>{r.icono} {r.titulo || 'Sin título'}</span>
      </span>
      {con.length > 0 && <span className="flex flex-wrap gap-1 text-xs">{con.map((c) => <ValorVista key={c.clave} def={c} v={r.propiedades[c.clave]} />)}</span>}
    </button>
  );
}

function Tablero({ base, vista, props, regs, abrir, nuevo }: VP) {
  const [arr, setArr] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [limites, setLimites] = useState<Record<string, number>>({});
  const prop = props.find((p) => p.clave === vista.agruparPor && p.tipo === 'seleccion');
  if (!prop) {
    return <EmptyState icon={<Layers />} title="Elige cómo agrupar" text="El tablero necesita una propiedad de tipo Selección para hacer columnas. Créala o elígela en las opciones de la vista (⋯)." />;
  }
  const grupos = agrupar(base.base!, prop.clave, regs);
  const cols = visiblesDe(vista, props).filter((c) => c.clave !== prop.clave);
  return (
    <div className="flex gap-3 overflow-x-auto pb-3">
      {grupos.map((g) => {
        const k = g.valor ?? '__sin';
        if (g.valor === null && !g.registros.length) return null;
        const lim = limites[k] ?? PASO_TARJETAS;
        return (
          <section key={k} aria-label={`Columna ${g.valor ?? 'Sin valor'}`}
            onDragOver={(e) => { if (arr) { e.preventDefault(); setSobre(k); } }} onDragLeave={() => setSobre((s) => (s === k ? null : s))}
            onDrop={(e) => { e.preventDefault(); if (arr) setValor(arr, prop.clave, g.valor ?? undefined); setArr(null); setSobre(null); }}
            className={cn('flex w-[min(272px,80vw)] shrink-0 flex-col gap-2 rounded-md bg-surface p-2', sobre === k && 'outline-2 outline-accent bg-accent-soft')}>
            <h3 className="flex items-center gap-2 px-1">{g.valor ? <Pill color={colorOpcion(prop, g.valor)}>{g.valor}</Pill> : <span className="text-xs text-text-muted">Sin {prop.nombre.toLowerCase()}</span>}<span className="text-xs text-text-muted">{g.registros.length}</span></h3>
            {g.registros.slice(0, lim).map((r) => <Tarjeta key={r.id} base={base} r={r} cols={cols} abrir={abrir} color={colorFila(base.base!, vista, r)} draggable onDragStart={() => setArr(r.id)} onDragEnd={() => { setArr(null); setSobre(null); }} arrastrando={arr === r.id} />)}
            <MostrarMas total={g.registros.length} visibles={lim} onMas={() => setLimites((l) => ({ ...l, [k]: lim + PASO_TARJETAS }))} />
            {!g.registros.length && <p className="px-1 py-4 text-center text-xs text-text-muted">Suelta aquí una tarjeta</p>}
            <button onClick={() => nuevo(g.valor ? { [prop.clave]: g.valor } : {})} className="flex h-7 items-center gap-1 rounded-sm px-1 text-left text-sm text-text-muted hover:bg-surface-hover"><Plus className="size-3.5" /> Nueva</button>
          </section>
        );
      })}
    </div>
  );
}

function Calendario({ vista, props, regs, abrir, nuevo, base }: VP) {
  const mes = useMes(new Date(), `vista:${vista.id}`);
  const prop = props.find((p) => p.clave === vista.propiedadFecha && p.tipo === 'fecha');
  const [estrecho, setEstrecho] = useState(() => innerWidth < 640);
  useEffect(() => { const f = () => setEstrecho(innerWidth < 640); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  if (!prop) return <EmptyState icon={<CalendarDays />} title="Elige una fecha" text="El calendario necesita una propiedad de tipo Fecha. Créala o elígela en las opciones de la vista (⋯)." />;
  void base;
  const eventos = regs.filter((r) => typeof r.propiedades[prop.clave] === 'string').map((r) => ({ id: r.id, fecha: String(r.propiedades[prop.clave]).slice(0, 10), titulo: r.titulo, icono: r.icono }));
  const sinFecha = regs.filter((r) => typeof r.propiedades[prop.clave] !== 'string');
  return (
    <div>
      <CabeceraMes mes={mes} />
      {mes.modo === 'semana'
        ? <SemanaGrid mes={mes} eventos={eventos} onAbrir={(e) => abrir(e.id)} onMover={(e, f) => setValor(e.id, prop.clave, f)} onCrear={(f) => nuevo({ [prop.clave]: f })} />
        : estrecho
        ? <AgendaMes mes={mes} eventos={eventos} onAbrir={(e) => abrir(e.id)} />
        : <MesGrid mes={mes} eventos={eventos} onAbrir={(e) => abrir(e.id)} onMover={(e, f) => setValor(e.id, prop.clave, f)} onCrear={(f) => nuevo({ [prop.clave]: f })} />}
      {sinFecha.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-text-muted">Sin fecha ({sinFecha.length})</summary>
          <ul className="mt-1 flex flex-wrap gap-1">{sinFecha.map((r) => <li key={r.id}><button onClick={() => abrir(r.id)} className="rounded-sm border border-border px-2 py-0.5 hover:bg-surface">{r.titulo || 'Sin título'}</button></li>)}</ul>
        </details>
      )}
    </div>
  );
}

function Lista({ base, vista, props, regs, abrir, nuevo }: VP) {
  const cols = visiblesDe(vista, props);
  const [lim, setLim] = useState(PASO_TARJETAS * 2);
  return (
    <ul>
      {regs.slice(0, lim).map((r) => { const c = colorFila(base.base!, vista, r); return (
        <li key={r.id} className={cn('border-b border-border', c && filaCls[c])}>
          <button onClick={() => abrir(r.id)} className="flex min-h-10 w-full flex-wrap items-center gap-x-3 gap-y-1 px-2 py-1.5 text-left text-sm hover:bg-surface">
            <span className={cn('min-w-0 flex-1 font-medium', !r.titulo && 'italic text-text-muted')}>{r.icono} {r.titulo || 'Sin título'}</span>
            {cols.filter((c) => r.propiedades[c.clave] !== undefined).map((c) => <span key={c.clave} className="text-xs"><ValorVista def={c} v={r.propiedades[c.clave]} /></span>)}
          </button>
        </li>
      ); })}
      {regs.length > lim && <li><MostrarMas total={regs.length} visibles={lim} onMas={() => setLim(lim + PASO_TARJETAS * 2)} /></li>}
      <li><button onClick={() => nuevo()} className="flex h-9 w-full items-center gap-1.5 px-2 text-left text-sm text-text-muted hover:bg-surface-hover"><Plus className="size-3.5" /> Nuevo</button></li>
    </ul>
  );
}

function Galeria({ base, vista, props, regs, abrir, nuevo }: VP) {
  const cols = visiblesDe(vista, props);
  const [lim, setLim] = useState(PASO_TARJETAS);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {regs.slice(0, lim).map((r) => { const c = colorFila(base.base!, vista, r); return (
        <button key={r.id} onClick={() => abrir(r.id)} className={cn('flex flex-col overflow-hidden rounded-md text-left shadow-card hover:bg-surface', c && filaCls[c])}>
          <span className="h-28 overflow-hidden whitespace-pre-line bg-surface p-3 text-xs text-text-muted" aria-hidden>{r.cuerpo ? fragmento(r.cuerpo, '', 140) : ' '}</span>
          <span className="flex flex-col gap-1.5 p-2.5 text-sm">
            <span className={cn('font-medium', !r.titulo && 'italic text-text-muted')}>{r.icono} {r.titulo || 'Sin título'}</span>
            {cols.filter((c) => r.propiedades[c.clave] !== undefined).length > 0 && <span className="flex flex-wrap gap-1 text-xs">{cols.filter((c) => r.propiedades[c.clave] !== undefined).map((c) => <ValorVista key={c.clave} def={c} v={r.propiedades[c.clave]} />)}</span>}
          </span>
        </button>
      ); })}
      {regs.length > lim && <div className="col-span-full"><MostrarMas total={regs.length} visibles={lim} onMas={() => setLim(lim + PASO_TARJETAS)} /></div>}
      <button onClick={() => nuevo()} className="flex min-h-40 items-center justify-center gap-1.5 rounded-md border border-dashed border-border-input text-sm text-text-muted hover:bg-surface"><Plus className="size-4" /> Nuevo</button>
    </div>
  );
}

/* ---------------- contenedor ---------------- */
export default function BaseView({ baseId, embebida }: { baseId: string; embebida?: boolean }) {
  const base = useLiveQuery(() => db.paginas.get(baseId).then((p) => p ?? null), [baseId]);
  const regs = useLiveQuery(() => registros(baseId), [baseId]);
  const tituloDentro = useLiveQuery(async () => { const d = base?.base?.origen?.dentroDe; return d ? (await db.paginas.get(d))?.titulo ?? '' : ''; }, [base?.base?.origen?.dentroDe]);
  const plantillas = useLiveQuery(async () => (base ? (await db.paginas.where('[espacioId+esPlantilla]').equals([base.espacioId, 1]).toArray()).filter((t) => !t.enPapeleraEn) : []), [base?.espacioId]) ?? [];
  const [vistaId, setVistaId] = useState<string | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const toast = useToast();

  if (base === undefined || regs === undefined) return <div className="h-40 animate-pulse rounded-md bg-surface" aria-label="Cargando base de datos" />;
  if (base === null || !base.base) return <p className="rounded-md border border-dashed border-border-input p-3 text-sm text-text-muted">Esta base de datos ya no existe.</p>;

  const def = base.base;
  const vista = def.vistas.find((v) => v.id === vistaId) ?? def.vistas[0];
  const filas = consultar(def, vista, regs);
  const nuevo = async (vals: Record<string, unknown> = {}) => {
    // los registros nuevos cumplen los filtros "es" de la vista, para que no desaparezcan nada más crearlos
    const extra = Object.fromEntries(vista.filtros.filter((f) => f.op === 'es' && f.clave !== '__titulo' && f.valor !== undefined).map((f) => [f.clave, f.valor]));
    const r = await crearRegistro(base.id, { ...extra, ...vals });
    setAbierto(r.id);
  };
  const props: VP = { base, vista, props: def.propiedades, regs: filas, abrir: setAbierto, nuevo };

  return (
    <div className={cn('base-view', embebida && 'my-2')} contentEditable={false} onKeyDown={(e) => embebida && e.stopPropagation()}>
      {embebida && (
        <a href={`#/w/${base.espacioId}/p/${base.id}`} className="mb-1 inline-flex items-center gap-1.5 text-base font-semibold">{base.icono} {base.titulo || 'Sin título'}</a>
      )}
      <div className="flex flex-wrap items-center gap-1 border-b border-border">
        <div role="tablist" aria-label="Vistas" className="flex min-w-0 items-center gap-0.5 overflow-x-auto">
          {def.vistas.map((v) => (
            <button key={v.id} role="tab" aria-selected={v.id === vista.id} onClick={() => setVistaId(v.id)}
              className={cn('-mb-px flex h-9 shrink-0 items-center gap-1.5 border-b-2 px-2 text-sm [&_svg]:size-4', v.id === vista.id ? 'border-text font-medium text-text' : 'border-transparent text-text-muted hover:text-text')}>
              {iconoVista[v.tipo]}{v.nombre}
            </button>
          ))}
        </div>
        <Menu trigger={<IconButton size="sm" label="Añadir vista"><Plus /></IconButton>}
            items={(Object.keys(NOMBRE_VISTA) as TipoVista[]).map((t) => ({ label: NOMBRE_VISTA[t], icon: iconoVista[t], onSelect: async () => { const id = await anadirVista(base.id, t); setVistaId(id); toast({ kind: 'success', text: `Vista ${NOMBRE_VISTA[t].toLowerCase()} creada` }); } }))} />
        <span className="flex-1" />
        <div className="flex items-center gap-0.5 py-1">
          <Filtros base={base} vista={vista} props={def.propiedades} />
          <Ordenar base={base} vista={vista} props={def.propiedades} />
          <OpcionesVista base={base} vista={vista} props={def.propiedades} plantillas={plantillas} regs={regs} />
          <Button size="sm" variant="primary" icon={<Plus className="size-3.5" />} onClick={() => nuevo()}>Nuevo</Button>
        </div>
      </div>
      {vista.filtros.length > 0 && (
        <div className="flex flex-wrap gap-1 py-1.5">
          {vista.filtros.map((f, i) => {
            const n = f.clave === TITULO ? 'Título' : def.propiedades.find((p) => p.clave === f.clave)?.nombre ?? f.clave;
            const t = f.clave === TITULO ? 'texto' : def.propiedades.find((p) => p.clave === f.clave)?.tipo ?? 'texto';
            const op = OPS[t].find((o) => o.op === f.op);
            return <Pill key={i} color="blue" shape="pill" onRemove={() => editarVista(base.id, vista.id, { filtros: vista.filtros.filter((_, j) => j !== i) })}>{n} {op?.label} {op?.sinValor ? '' : String(f.valor ?? '')}</Pill>;
          })}
        </div>
      )}
      <div className="pt-2">
        {regs.length === 0 && vista.tipo !== 'calendario' ? (
          esConsulta(def)
            ? <EmptyState icon={<Filter />} title="Ninguna página cumple estas condiciones" text={describirOrigen(def.origen, tituloDentro)} action={<Button variant="primary" onClick={() => nuevo()}>Crear una que las cumpla</Button>} />
            : <EmptyState icon={<Plus />} title="Esta base está vacía" text="Cada registro es una página con sus propiedades." action={<Button variant="primary" onClick={() => nuevo()}>Crear el primero</Button>} />
        ) : filas.length === 0 && vista.tipo !== 'calendario' ? (
          <EmptyState icon={<Filter />} title="Ningún registro cumple los filtros" action={<Button onClick={() => editarVista(base.id, vista.id, { filtros: [] })}>Quitar filtros</Button>} />
        ) : vista.tipo === 'tabla' ? <Tabla {...props} />
          : vista.tipo === 'tablero' ? <Tablero {...props} />
          : vista.tipo === 'calendario' ? <Calendario {...props} />
          : vista.tipo === 'lista' ? <Lista {...props} />
          : <Galeria {...props} />}
      </div>
      <RegistroPanel base={base} id={abierto} onClose={() => setAbierto(null)} />
    </div>
  );
}
