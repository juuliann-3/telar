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

/** Escribir en el editor abierto como si se tecleara (con atajos de Markdown). Lo registra el editor al estar listo. */
export const teclado = { escribir: null as null | ((texto: string) => void) };

/** Espacio activo, para piezas que viven dentro del editor (enlaces). */
export const actual = { espacioId: '' };

/** Mientras se crea una página (operación asíncrona) y se carga su pantalla, las teclas se guardan aquí:
 *  primero el título y, si se pulsa Enter, lo que va al cuerpo. El título las recoge al aparecer y el editor
 *  recibe el resto en cuanto está listo, para no perder nada aunque se escriba muy deprisa. */
export const bufferTitulo = {
  activo: false,
  texto: '',
  cuerpo: '',
  enter: false,
  quitar: null as null | (() => void),
  empezar() {
    this.parar();
    this.activo = true; this.texto = ''; this.cuerpo = ''; this.enter = false;
    const f = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter' && !this.enter) { this.enter = true; e.preventDefault(); return; }
      if (e.key === 'Enter') { this.cuerpo += '\n'; e.preventDefault(); return; }
      if (e.key.length === 1) { if (this.enter) this.cuerpo += e.key; else this.texto += e.key; e.preventDefault(); }
      else if (e.key === 'Backspace') { if (this.enter) this.cuerpo = this.cuerpo.slice(0, -1); else this.texto = this.texto.slice(0, -1); e.preventDefault(); }
    };
    addEventListener('keydown', f, true);
    this.quitar = () => removeEventListener('keydown', f, true);
    setTimeout(() => this.parar(), 6000); // por si nunca aparece la página
  },
  /** Devuelve el título tecleado. Si ya se pulsó Enter, sigue guardando lo del cuerpo hasta que el editor lo pida. */
  tomar(): { titulo: string; enter: boolean } {
    const r = { titulo: this.texto, enter: this.enter };
    if (!this.enter) this.parar();
    return r;
  },
  /** Lo tecleado para el cuerpo; deja de capturar. */
  tomarCuerpo(): string { const t = this.cuerpo; this.parar(); return t; },
  parar() { this.quitar?.(); this.quitar = null; this.activo = false; this.texto = ''; this.cuerpo = ''; this.enter = false; },
};
