// Pestañas de páginas abiertas (escritorio). Por espacio y guardadas en localStorage.
// Abrir una página normal sustituye la pestaña activa; Ctrl/Cmd+clic, clic central o «Abrir en pestaña nueva» añade otra.
import { create } from 'zustand';
import { ir } from './router';

interface Lista { ids: string[]; activa: string | null }
interface Pestanas {
  porEspacio: Record<string, Lista>;
  /** Llamado al mostrar una página: la activa si ya está abierta; si no, ocupa la pestaña activa. */
  seguir: (esp: string, id: string) => void;
  abrirEnNueva: (esp: string, id: string) => void;
  cerrar: (esp: string, id: string) => void;
  quitarPaginas: (esp: string, ids: string[]) => void;
}

const CLAVE = 'pestanas';
const leer = (): Record<string, Lista> => { try { return JSON.parse(localStorage.getItem(CLAVE) ?? '{}'); } catch { return {}; } };
const guardar = (v: Record<string, Lista>) => { try { localStorage.setItem(CLAVE, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
const MAX = 12;

export const usePestanas = create<Pestanas>((set, get) => {
  const poner = (esp: string, l: Lista) => { const porEspacio = { ...get().porEspacio, [esp]: l }; guardar(porEspacio); set({ porEspacio }); };
  // la nueva va justo después de la activa
  const insertar = (ids: string[], activa: string | null, id: string) => {
    const sin = ids.filter((x) => x !== id);
    const i = activa ? sin.indexOf(activa) : -1;
    sin.splice(i + 1, 0, id);
    return sin.slice(-MAX);
  };
  return {
    porEspacio: leer(),
    seguir: (esp, id) => {
      const l = get().porEspacio[esp] ?? { ids: [], activa: null };
      if (l.ids.includes(id)) { if (l.activa !== id) poner(esp, { ...l, activa: id }); return; }
      if (!l.ids.length || !l.activa || !l.ids.includes(l.activa)) { poner(esp, { ids: insertar(l.ids, null, id), activa: id }); return; }
      poner(esp, { ids: l.ids.map((x) => (x === l.activa ? id : x)), activa: id });
    },
    abrirEnNueva: (esp, id) => {
      const l = get().porEspacio[esp] ?? { ids: [], activa: null };
      poner(esp, { ids: insertar(l.ids, l.activa, id), activa: id });
      ir({ s: 'pagina', esp, id });
    },
    cerrar: (esp, id) => {
      const l = get().porEspacio[esp]; if (!l) return;
      const i = l.ids.indexOf(id);
      const ids = l.ids.filter((x) => x !== id);
      if (l.activa !== id) { poner(esp, { ...l, ids }); return; }
      const sig = ids[Math.min(i, ids.length - 1)] ?? null;
      poner(esp, { ids, activa: sig });
      ir(sig ? { s: 'pagina', esp, id: sig } : { s: 'inicio', esp });
    },
    quitarPaginas: (esp, quitar) => {
      const l = get().porEspacio[esp]; if (!l || !quitar.some((q) => l.ids.includes(q))) return;
      const ids = l.ids.filter((x) => !quitar.includes(x));
      poner(esp, { ids, activa: l.activa && ids.includes(l.activa) ? l.activa : ids[0] ?? null });
    },
  };
});

/** ¿El clic pide pestaña nueva? (Ctrl o Cmd, o botón central) */
export const pidePestanaNueva = (e: { ctrlKey: boolean; metaKey: boolean; button?: number }) => e.ctrlKey || e.metaKey || e.button === 1;
