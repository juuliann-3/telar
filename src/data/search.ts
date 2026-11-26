import MiniSearch from 'minisearch';
import type { ID, Pagina } from './db';
import { normalizar } from './text';

interface Doc { id: ID; espacioId: ID; titulo: string; cuerpo: string; tags: string }

/** Índice de texto completo en memoria, por espacio. Se construye al abrir el espacio y se actualiza al guardar. */
class Busqueda {
  private indices = new Map<ID, MiniSearch<Doc>>();
  private listos = new Set<ID>();

  private nuevo() {
    return new MiniSearch<Doc>({
      fields: ['titulo', 'cuerpo', 'tags'],
      storeFields: ['titulo'],
      processTerm: (t) => normalizar(t) || null,
      searchOptions: { boost: { titulo: 3, tags: 2 }, prefix: true, fuzzy: 0.15, combineWith: 'AND' },
    });
  }

  private doc(p: Pagina): Doc {
    const tags = Array.isArray(p.propiedades.tags) ? (p.propiedades.tags as unknown[]).join(' ') : '';
    return { id: p.id, espacioId: p.espacioId, titulo: p.titulo, cuerpo: p.cuerpo.replace(/[#*_`>[\]|]/g, ' '), tags };
  }

  construir(espacioId: ID, ps: Pagina[]) {
    const ms = this.nuevo();
    ms.addAll(ps.filter((p) => !p.enPapeleraEn).map((p) => this.doc(p)));
    this.indices.set(espacioId, ms);
    this.listos.add(espacioId);
  }

  /** F2: construye por partes, cediendo el hilo entre bloques, para no frenar el arranque. */
  //    Lo que se guarda mientras tanto entra por poner(); aquí se salta lo que ya esté (es más nuevo que la foto `ps`).
  async construirPorPartes(espacioId: ID, ps: Pagina[]) {
    const ms = this.nuevo();
    this.listos.delete(espacioId);
    this.indices.set(espacioId, ms); // ya usable (parcial) mientras se llena
    const docs = ps.filter((p) => !p.enPapeleraEn);
    for (let i = 0; i < docs.length; i += 50) {
      if (this.indices.get(espacioId) !== ms) return; // otro índice lo sustituyó
      for (const p of docs.slice(i, i + 50)) if (!ms.has(p.id) && !this.quitados.has(p.id)) ms.add(this.doc(p));
      await new Promise((r) => setTimeout(r, 0));
    }
    this.quitados.clear();
    if (this.indices.get(espacioId) === ms) this.listos.add(espacioId);
  }

  /** Índice completo (no a medio construir). */
  listo(espacioId: ID) { return this.listos.has(espacioId); }
  quitarEspacio(espacioId: ID) { this.indices.delete(espacioId); this.listos.delete(espacioId); }
  private quitados = new Set<ID>();

  tiene(espacioId: ID) { return this.indices.has(espacioId); }

  poner(p: Pagina) {
    const ms = this.indices.get(p.espacioId);
    if (!ms) return;
    if (ms.has(p.id)) ms.replace(this.doc(p)); else ms.add(this.doc(p));
  }

  quitar(p: Pagina) {
    const ms = this.indices.get(p.espacioId);
    if (!this.listos.has(p.espacioId)) this.quitados.add(p.id); // que la construcción en curso no la vuelva a meter
    if (ms?.has(p.id)) ms.discard(p.id);
  }

  buscar(espacioId: ID, q: string, limite = 30): { id: ID; titulo: string; score: number }[] {
    const ms = this.indices.get(espacioId);
    if (!ms || !q.trim()) return [];
    return ms.search(q).slice(0, limite).map((r) => ({ id: r.id as ID, titulo: r.titulo as string, score: r.score }));
  }
}

export const busqueda = new Busqueda();
