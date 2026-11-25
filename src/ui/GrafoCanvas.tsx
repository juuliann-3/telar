// Grafo dibujado en canvas con simulación de fuerzas (d3-force).
// Arrastrar el fondo mueve la vista, la rueda o dos dedos hacen zoom, arrastrar un nodo lo recoloca,
// clic en un nodo abre la página. Colores leídos de los tokens (variables CSS) en cada dibujo.
import { useEffect, useRef, useState } from 'react';
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type Simulation, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3-force';
import type { Arista, Nodo } from '../data/grafo';
import { normalizar } from '../data/text';

type N = Nodo & SimulationNodeDatum;
type L = SimulationLinkDatum<N>;

interface Props {
  nodos: Nodo[];
  aristas: Arista[];
  actualId?: string;
  resaltar?: string;          // texto de búsqueda: los nodos que coinciden se destacan
  onAbrir: (n: Nodo) => void;
  etiquetas?: 'siempre' | 'auto';
  className?: string;
  descripcion: string;        // texto alternativo
}

const radio = (n: Nodo) => 4 + Math.min(10, Math.sqrt(n.grado) * 2.2);

export function GrafoCanvas({ nodos, aristas, actualId, resaltar, onAbrir, etiquetas = 'auto', className, descripcion }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sim = useRef<Simulation<N, L> | null>(null);
  const datos = useRef<{ n: N[]; l: L[] }>({ n: [], l: [] });
  const vista = useRef({ x: 0, y: 0, k: 1 });
  const hover = useRef<N | null>(null);
  const dibujar = useRef<() => void>(() => {});
  const encuadrar = useRef<() => void>(() => {});
  const [, setTick] = useState(0);

  // (re)construir la simulación cuando cambian los datos, conservando posiciones
  useEffect(() => {
    const prev = new Map(datos.current.n.map((n) => [n.id, n]));
    const n: N[] = nodos.map((x) => { const p = prev.get(x.id); return { ...x, x: p?.x, y: p?.y, vx: p?.vx, vy: p?.vy }; });
    const ids = new Set(n.map((x) => x.id));
    const l: L[] = aristas.filter((a) => ids.has(a.a) && ids.has(a.b)).map((a) => ({ source: a.a, target: a.b }));
    datos.current = { n, l };
    sim.current?.stop();
    const s = forceSimulation<N, L>(n)
      .force('link', forceLink<N, L>(l).id((d) => d.id).distance(48).strength(0.6))
      .force('carga', forceManyBody<N>().strength(-120).distanceMax(400))
      .force('choque', forceCollide<N>().radius((d) => radio(d) + 3))
      .force('centro', forceCenter(0, 0))
      .force('x', forceX<N>(0).strength(0.04))
      .force('y', forceY<N>(0).strength(0.04))
      .alpha(prev.size ? 0.4 : 1)
      .on('tick', () => dibujar.current());
    // la primera vez, cuando se asienta, se encuadra todo el grafo en el lienzo
    if (!prev.size) s.on('end', () => encuadrar.current());
    sim.current = s;
    return () => { s.stop(); };
  }, [nodos, aristas]);

  // dibujo
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    const leer = () => { const cs = getComputedStyle(document.documentElement); return (v: string) => cs.getPropertyValue(v).trim(); };
    const q = resaltar ? normalizar(resaltar) : '';
    dibujar.current = () => {
      const c = leer();
      const dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth, h = cv.clientHeight;
      if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const { x: vx, y: vy, k } = vista.current;
      ctx.translate(w / 2 + vx, h / 2 + vy);
      ctx.scale(k, k);
      const hv = hover.current;
      const vecinos = new Set<string>();
      if (hv) { vecinos.add(hv.id); for (const l of datos.current.l) { const s = l.source as N, t = l.target as N; if (s.id === hv.id) vecinos.add(t.id); if (t.id === hv.id) vecinos.add(s.id); } }
      // aristas
      ctx.lineWidth = 1 / k;
      for (const l of datos.current.l) {
        const s = l.source as N, t = l.target as N;
        if (s.x == null || t.x == null) continue;
        const activa = hv && (s.id === hv.id || t.id === hv.id);
        ctx.strokeStyle = activa ? c('--accent') : c('--border-input');
        ctx.globalAlpha = hv && !activa ? 0.15 : activa ? 0.9 : 0.5;
        ctx.beginPath(); ctx.moveTo(s.x, s.y!); ctx.lineTo(t.x, t.y!); ctx.stroke();
      }
      // nodos
      for (const n of datos.current.n) {
        if (n.x == null) continue;
        const coincide = q && normalizar(n.titulo).includes(q);
        const apagado = (hv && !vecinos.has(n.id)) || (q && !coincide);
        ctx.globalAlpha = apagado ? 0.2 : 1;
        ctx.fillStyle = n.id === actualId || coincide ? c('--accent') : n.tipo === 'fantasma' ? c('--surface-active') : n.tipo === 'diaria' ? c('--tag-blue-bg') : n.tipo === 'base' ? c('--tag-green-text') : c('--text-muted');
        ctx.beginPath(); ctx.arc(n.x, n.y!, radio(n), 0, Math.PI * 2); ctx.fill();
        if (n.tipo === 'fantasma') { ctx.strokeStyle = c('--border-input'); ctx.setLineDash([2 / k, 2 / k]); ctx.stroke(); ctx.setLineDash([]); }
        if (n.id === actualId) { ctx.strokeStyle = c('--accent'); ctx.lineWidth = 2 / k; ctx.beginPath(); ctx.arc(n.x, n.y!, radio(n) + 3, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1 / k; }
      }
      // etiquetas
      const fs = 12 / k;
      ctx.font = `${fs}px ${c('--font-sans') || 'sans-serif'}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (const n of datos.current.n) {
        if (n.x == null) continue;
        const ver = etiquetas === 'siempre' || k > 0.9 || n.grado >= 3 || n.id === actualId || vecinos.has(n.id) || (q && normalizar(n.titulo).includes(q));
        if (!ver) continue;
        const apagado = (hv && !vecinos.has(n.id)) || (q && !normalizar(n.titulo).includes(q));
        ctx.globalAlpha = apagado ? 0.25 : 1;
        const t = n.titulo.length > 28 ? n.titulo.slice(0, 27) + '…' : n.titulo;
        ctx.lineWidth = 3 / k; ctx.strokeStyle = c('--bg'); ctx.strokeText(t, n.x, n.y! + radio(n) + 3 / k);
        ctx.fillStyle = c('--text'); ctx.fillText(t, n.x, n.y! + radio(n) + 3 / k);
      }
      ctx.globalAlpha = 1;
    };
    dibujar.current();
    // redibujar al cambiar el tema o el tamaño
    const mo = new MutationObserver(() => dibujar.current());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const ro = new ResizeObserver(() => dibujar.current());
    ro.observe(cv);
    return () => { mo.disconnect(); ro.disconnect(); };
  }, [actualId, resaltar, etiquetas]);

  // interacción
  useEffect(() => {
    const cv = ref.current!;
    const aMundo = (e: { clientX: number; clientY: number }) => {
      const r = cv.getBoundingClientRect(); const { x, y, k } = vista.current;
      return { x: (e.clientX - r.left - r.width / 2 - x) / k, y: (e.clientY - r.top - r.height / 2 - y) / k };
    };
    const nodoEn = (p: { x: number; y: number }) => {
      let mejor: N | null = null, dist = Infinity;
      for (const n of datos.current.n) { if (n.x == null) continue; const d = Math.hypot(n.x - p.x, n.y! - p.y); if (d < radio(n) + 6 / vista.current.k && d < dist) { mejor = n; dist = d; } }
      return mejor;
    };
    const punteros = new Map<number, { x: number; y: number }>();
    let arrastre: { tipo: 'nodo'; n: N; movido: boolean } | { tipo: 'fondo'; x0: number; y0: number; vx: number; vy: number; movido: boolean } | null = null;
    let pinza: { d0: number; k0: number } | null = null;

    const down = (e: PointerEvent) => {
      cv.setPointerCapture(e.pointerId);
      punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (punteros.size === 2) {
        const [a, b] = [...punteros.values()];
        pinza = { d0: Math.hypot(a.x - b.x, a.y - b.y), k0: vista.current.k };
        arrastre = null;
        return;
      }
      const n = nodoEn(aMundo(e));
      if (n) { arrastre = { tipo: 'nodo', n, movido: false }; n.fx = n.x; n.fy = n.y; sim.current?.alphaTarget(0.2).restart(); }
      else arrastre = { tipo: 'fondo', x0: e.clientX, y0: e.clientY, vx: vista.current.x, vy: vista.current.y, movido: false };
    };
    const move = (e: PointerEvent) => {
      if (punteros.has(e.pointerId)) punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinza && punteros.size === 2) {
        const [a, b] = [...punteros.values()];
        vista.current.k = Math.max(0.2, Math.min(4, pinza.k0 * Math.hypot(a.x - b.x, a.y - b.y) / pinza.d0));
        dibujar.current(); return;
      }
      if (!arrastre) {
        const n = nodoEn(aMundo(e));
        if (n !== hover.current) { hover.current = n; cv.style.cursor = n ? 'pointer' : 'grab'; dibujar.current(); }
        return;
      }
      if (arrastre.tipo === 'nodo') { const p = aMundo(e); arrastre.n.fx = p.x; arrastre.n.fy = p.y; arrastre.movido = true; }
      else {
        const dx = e.clientX - arrastre.x0, dy = e.clientY - arrastre.y0;
        if (Math.abs(dx) + Math.abs(dy) > 3) arrastre.movido = true;
        vista.current.x = arrastre.vx + dx; vista.current.y = arrastre.vy + dy; dibujar.current();
      }
    };
    const up = (e: PointerEvent) => {
      punteros.delete(e.pointerId);
      if (punteros.size < 2) pinza = null;
      if (arrastre?.tipo === 'nodo') {
        arrastre.n.fx = null; arrastre.n.fy = null; sim.current?.alphaTarget(0);
        if (!arrastre.movido) onAbrir(arrastre.n);
      }
      arrastre = null;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = cv.getBoundingClientRect();
      const mx = e.clientX - r.left - r.width / 2, my = e.clientY - r.top - r.height / 2;
      const v = vista.current; const k2 = Math.max(0.2, Math.min(4, v.k * Math.exp(-e.deltaY * 0.0015)));
      v.x = mx - ((mx - v.x) * k2) / v.k; v.y = my - ((my - v.y) * k2) / v.k; v.k = k2;
      dibujar.current();
    };
    const leave = () => { if (hover.current) { hover.current = null; dibujar.current(); } };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', wheel, { passive: false }); cv.addEventListener('pointerleave', leave);
    return () => { cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); cv.removeEventListener('wheel', wheel); cv.removeEventListener('pointerleave', leave); };
  }, [onAbrir]);

  encuadrar.current = () => {
    const cv = ref.current; const ns = datos.current.n.filter((n) => n.x != null);
    if (!cv || !ns.length) return;
    const xs = ns.map((n) => n.x!), ys = ns.map((n) => n.y!);
    const minX = Math.min(...xs) - 40, maxX = Math.max(...xs) + 40, minY = Math.min(...ys) - 30, maxY = Math.max(...ys) + 40;
    const k = Math.max(0.3, Math.min(2.5, Math.min(cv.clientWidth / (maxX - minX), cv.clientHeight / (maxY - minY))));
    vista.current = { k, x: -((minX + maxX) / 2) * k, y: -((minY + maxY) / 2) * k };
    dibujar.current();
  };
  const zoom = (f: number) => { vista.current.k = Math.max(0.2, Math.min(4, vista.current.k * f)); dibujar.current(); setTick((t) => t + 1); };
  const centrar = () => { encuadrar.current(); setTick((t) => t + 1); };

  return (
    <div className={`relative ${className ?? ''}`}>
      <canvas ref={ref} role="img" aria-label={descripcion} className="block size-full touch-none cursor-grab" />
      <div className="absolute bottom-2 right-2 flex gap-1">
        <button aria-label="Acercar" onClick={() => zoom(1.25)} className="flex size-7 items-center justify-center rounded-sm border border-border bg-bg text-sm hover:bg-surface-hover">+</button>
        <button aria-label="Alejar" onClick={() => zoom(0.8)} className="flex size-7 items-center justify-center rounded-sm border border-border bg-bg text-sm hover:bg-surface-hover">−</button>
        <button aria-label="Centrar" onClick={centrar} className="flex h-7 items-center justify-center rounded-sm border border-border bg-bg px-2 text-xs hover:bg-surface-hover">Centrar</button>
      </div>
    </div>
  );
}
