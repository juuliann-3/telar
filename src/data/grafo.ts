// Grafo de enlaces: nodos = páginas, aristas = [[enlaces]] resueltos por título.
import type { Enlace, ID, Pagina } from './db';

export interface Nodo { id: string; titulo: string; icono?: string; grado: number; tipo: 'pagina' | 'diaria' | 'fantasma' | 'base' }
export interface Arista { a: string; b: string }
export interface Grafo { nodos: Nodo[]; aristas: Arista[] }

export interface OpcionesGrafo {
  diarias?: boolean;      // incluir notas diarias
  huerfanas?: boolean;    // incluir páginas sin enlaces
  fantasmas?: boolean;    // incluir enlaces a páginas que no existen
  plantillas?: boolean;
  centro?: ID;            // grafo local: solo vecinos de esta página
  profundidad?: number;   // saltos desde el centro (1 o 2)
}

export function construirGrafo(paginas: Pagina[], enlaces: Enlace[], o: OpcionesGrafo = {}): Grafo {
  const vivas = paginas.filter((p) => !p.enPapeleraEn && (o.plantillas || !p.esPlantilla) && (o.diarias !== false || !p.fechaDiaria));
  const porId = new Map(vivas.map((p) => [p.id, p]));
  // título normalizado → página (si hay duplicados, la más antigua, igual que al resolver enlaces)
  const porTitulo = new Map<string, Pagina>();
  for (const p of [...vivas].sort((a, b) => a.creadoEn - b.creadoEn)) if (p.tituloNorm && !porTitulo.has(p.tituloNorm)) porTitulo.set(p.tituloNorm, p);

  const nodos = new Map<string, Nodo>();
  const ponerNodo = (p: Pagina) => { if (!nodos.has(p.id)) nodos.set(p.id, { id: p.id, titulo: p.titulo || 'Sin título', icono: p.icono, grado: 0, tipo: p.base ? 'base' : p.fechaDiaria ? 'diaria' : 'pagina' }); };
  vivas.forEach(ponerNodo);

  const vistas = new Set<string>();
  const aristas: Arista[] = [];
  for (const e of enlaces) {
    const origen = porId.get(e.origenId);
    if (!origen) continue;
    let destinoId: string;
    const d = porTitulo.get(e.destinoNorm);
    if (d) destinoId = d.id;
    else if (o.fantasmas) {
      destinoId = `fantasma:${e.destinoNorm}`;
      if (!nodos.has(destinoId)) nodos.set(destinoId, { id: destinoId, titulo: e.texto.replace(/^!?\[\[|\]\]$/g, '').split(/[#|]/)[0], grado: 0, tipo: 'fantasma' });
    } else continue;
    if (destinoId === origen.id) continue;
    const k = origen.id < destinoId ? `${origen.id}|${destinoId}` : `${destinoId}|${origen.id}`;
    if (vistas.has(k)) continue;
    vistas.add(k);
    aristas.push({ a: origen.id, b: destinoId });
  }
  for (const a of aristas) { nodos.get(a.a)!.grado++; nodos.get(a.b)!.grado++; }

  let ids = new Set(nodos.keys());
  if (o.centro && nodos.has(o.centro)) {
    ids = new Set([o.centro]);
    for (let i = 0; i < (o.profundidad ?? 1); i++) {
      const borde = new Set(ids);
      for (const a of aristas) { if (borde.has(a.a)) ids.add(a.b); if (borde.has(a.b)) ids.add(a.a); }
    }
  } else if (!o.huerfanas) {
    for (const n of nodos.values()) if (n.grado === 0) ids.delete(n.id);
  }
  return { nodos: [...nodos.values()].filter((n) => ids.has(n.id)), aristas: aristas.filter((a) => ids.has(a.a) && ids.has(a.b)) };
}
