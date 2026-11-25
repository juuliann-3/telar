// S17 Calendario global: notas diarias + todo lo que tiene fecha en las bases de datos.
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarDays } from 'lucide-react';
import { db, type Pagina } from '../data/db';
import { abrirDiaria } from '../data/repo';
import { crearBase, crearRegistro, setValor, TITULO } from '../data/bases';
import { cn } from '../ui/cn';
import { useToast } from '../ui/overlays';
import { AgendaMes, CabeceraMes, MesGrid, SemanaGrid, useMes, type Evento } from '../ui/MesGrid';
import { ir } from '../lib/router';
import Shell from '../shell/Shell';

/** Propiedad de fecha que usa cada base: la de su primera vista de calendario, o la primera de tipo fecha. */
export const fechaDeBase = (b: Pagina): string | undefined =>
  b.base?.vistas.find((v) => v.tipo === 'calendario' && v.propiedadFecha)?.propiedadFecha ?? b.base?.propiedades.find((p) => p.tipo === 'fecha')?.clave;

export default function Calendario({ esp }: { esp: string }) {
  const mes = useMes(new Date(), `global:${esp}`);
  const toast = useToast();
  const ps = useLiveQuery(() => db.paginas.where('espacioId').equals(esp).toArray(), [esp]);
  const espacio = useLiveQuery(() => db.espacios.get(esp), [esp]);
  const [ocultas, setOcultas] = useState<Set<string>>(() => { try { return new Set(JSON.parse(localStorage.getItem(`cal-ocultas:${esp}`) ?? '[]')); } catch { return new Set(); } });
  const [estrecho, setEstrecho] = useState(() => innerWidth < 640);
  useEffect(() => { const f = () => setEstrecho(innerWidth < 640); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  useEffect(() => { document.title = 'Calendario · Notas'; }, []);
  useEffect(() => { try { localStorage.setItem(`cal-ocultas:${esp}`, JSON.stringify([...ocultas])); } catch { /* */ } }, [ocultas, esp]);

  const vivas = (ps ?? []).filter((p) => !p.enPapeleraEn);
  const bases = vivas.filter((p) => p.base && fechaDeBase(p));
  const porId = new Map(vivas.map((p) => [p.id, p]));
  const fuentes = [{ id: 'diario', nombre: 'Notas diarias', icono: '📓' }, ...bases.map((b) => ({ id: b.id, nombre: b.titulo || 'Sin título', icono: b.icono ?? '🗃️' }))];

  const eventos: Evento[] = [];
  if (!ocultas.has('diario')) for (const p of vivas) if (p.fechaDiaria) eventos.push({ id: p.id, fecha: p.fechaDiaria, titulo: 'Nota diaria', icono: '📓', arrastrable: false, tono: 'diaria' });
  for (const p of vivas) {
    const b = p.padreId ? porId.get(p.padreId) : undefined;
    if (!b?.base || ocultas.has(b.id)) continue;
    const k = fechaDeBase(b);
    const f = k ? p.propiedades[k] : undefined;
    if (typeof f === 'string' && /^\d{4}-\d{2}-\d{2}/.test(f)) eventos.push({ id: p.id, fecha: f.slice(0, 10), titulo: p.titulo, icono: p.icono ?? b.icono });
  }

  const abrir = (e: Evento) => ir({ s: 'pagina', esp, id: e.id });
  const dia = async (f: string) => { const p = await abrirDiaria(esp, f); ir({ s: 'pagina', esp, id: p.id }); };
  const mover = async (e: Evento, f: string) => {
    const p = porId.get(e.id); const b = p?.padreId ? porId.get(p.padreId) : undefined; const k = b && fechaDeBase(b);
    if (p && k) { await setValor(p.id, k, f); toast({ kind: 'success', text: `«${p.titulo || 'Sin título'}» movido al ${new Date(f + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}` }); }
  };
  const crear = async (f: string) => {
    // los eventos sueltos van a la base «Eventos» del espacio (se crea la primera vez)
    let bid = espacio?.ajustes.baseEventosId;
    if (!bid || !porId.get(bid)?.base) {
      const b = await crearBase(esp, null, 'Eventos');
      await db.paginas.update(b.id, { icono: '🗓️' });
      bid = b.id;
      if (espacio) await db.espacios.update(esp, { ajustes: { ...espacio.ajustes, baseEventosId: bid } });
      toast({ kind: 'info', text: 'He creado la base «Eventos» para guardar lo que añadas en el calendario' });
    }
    const r = await crearRegistro(bid, { [TITULO]: '', fecha: f });
    ir({ s: 'pagina', esp, id: r.id });
  };

  return (
    <Shell esp={esp} header={<span className="flex items-center gap-1.5 px-1.5 text-sm text-text-muted"><CalendarDays className="size-4" /> Calendario</span>}>
      <div className="mx-auto max-w-(--layout-content-wide) px-4 pb-24 pt-6 md:px-8">
        <CabeceraMes mes={mes} />
        <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Qué mostrar">
          {fuentes.map((f) => (
            <button key={f.id} aria-pressed={!ocultas.has(f.id)} onClick={() => setOcultas((s) => { const n = new Set(s); if (n.has(f.id)) n.delete(f.id); else n.add(f.id); return n; })}
              className={cn('flex h-7 items-center gap-1.5 rounded-pill border px-2.5 text-xs', ocultas.has(f.id) ? 'border-border text-text-muted line-through' : 'border-accent bg-accent-soft text-text')}>
              <span>{f.icono}</span>{f.nombre}
            </button>
          ))}
        </div>
        {ps === undefined ? <div className="h-96 animate-pulse rounded-md bg-surface" />
          : mes.modo === 'semana' ? <SemanaGrid mes={mes} eventos={eventos} onAbrir={abrir} onMover={mover} onCrear={crear} onDia={dia} />
          : estrecho ? <AgendaMes mes={mes} eventos={eventos} onAbrir={abrir} onDia={dia} />
          : <MesGrid mes={mes} eventos={eventos} onAbrir={abrir} onMover={mover} onCrear={crear} onDia={dia} />}
        <p className="mt-3 text-xs text-text-muted">Pulsa un número para abrir la nota de ese día · «+» crea un evento · arrastra para cambiar la fecha.</p>
      </div>
    </Shell>
  );
}
