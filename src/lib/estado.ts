import { create } from 'zustand';

export type Tema = 'claro' | 'oscuro' | 'sistema';

interface Estado {
  tema: Tema;
  barraAbierta: boolean;
  panelAbierto: boolean;
  buscador: boolean;
  comandos: boolean;
  setTema: (t: Tema) => void;
  alternarBarra: () => void;
  alternarPanel: () => void;
  setBuscador: (o: boolean) => void;
  setComandos: (o: boolean) => void;
}

const leer = <T,>(k: string, def: T): T => {
  try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : def; } catch { return def; }
};
const guardar = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };

export function aplicarTema(t: Tema) {
  const oscuro = t === 'oscuro' || (t === 'sistema' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = oscuro ? 'dark' : 'light';
}

export const useEstado = create<Estado>((set) => ({
  tema: leer<Tema>('tema', 'sistema'),
  // en móvil la barra siempre empieza cerrada (es un cajón); en escritorio se recuerda
  barraAbierta: typeof innerWidth === 'number' && innerWidth < 900 ? false : leer('barra', true),
  panelAbierto: leer('panel', false),
  buscador: false,
  comandos: false,
  setTema: (tema) => { guardar('tema', tema); aplicarTema(tema); set({ tema }); },
  alternarBarra: () => set((s) => { if (innerWidth >= 900) guardar('barra', !s.barraAbierta); return { barraAbierta: !s.barraAbierta }; }),
  alternarPanel: () => set((s) => { guardar('panel', !s.panelAbierto); return { panelAbierto: !s.panelAbierto }; }),
  setBuscador: (buscador) => set({ buscador }),
  setComandos: (comandos) => set({ comandos }),
}));

/** Espacio activo, para piezas que viven dentro del editor (enlaces). */
export const actual = { espacioId: '' };
