// Sincronización automática: al abrir, 5 s después de dejar de escribir, cada 60 s con la pestaña visible,
// al volver a la pestaña y al recuperar conexión.
import { useEffect } from 'react';
import { create } from 'zustand';
import { db } from '../data/db';
import { ErrorGitHub } from './github';
import { leerConfig, sincronizar, type Resultado } from './motor';

export type EstadoSync = 'sin-configurar' | 'al-dia' | 'pendiente' | 'sincronizando' | 'error' | 'sin-conexion';

interface S {
  estado: EstadoSync;
  ultima: number | null;
  error: string | null;
  conflictos: string[];
  set: (p: Partial<S>) => void;
}
export const useSync = create<S>((set) => ({ estado: 'sin-configurar', ultima: null, error: null, conflictos: [], set: (p) => set(p) }));

let espera: number | undefined;
let reintento = 0;
let escuchando = false;
let sincronizando = false;

export async function sincronizarAhora(): Promise<Resultado | null> {
  const st = useSync.getState();
  if (!(await leerConfig())) { st.set({ estado: 'sin-configurar' }); return null; }
  if (!navigator.onLine) { st.set({ estado: 'sin-conexion' }); return null; }
  st.set({ estado: 'sincronizando', error: null });
  sincronizando = true;
  try {
    const r = await sincronizar();
    reintento = 0;
    st.set({ estado: 'al-dia', ultima: Date.now(), conflictos: r.conflictos.length ? r.conflictos : useSync.getState().conflictos });
    return r;
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Error desconocido';
    const red = e instanceof ErrorGitHub && e.codigo === 'red';
    st.set({ estado: red ? 'sin-conexion' : 'error', error: msg });
    // reintento con espera creciente para errores pasajeros (red, límite, carreras)
    if (e instanceof ErrorGitHub && ['red', 'limite', 'conflicto', 'otro'].includes(e.codigo)) {
      reintento = Math.min(reintento + 1, 6);
      programar(1000 * 2 ** reintento * 5);
    }
    return null;
  } finally {
    // los cambios que la propia sync escribe en IndexedDB no cuentan como pendientes
    setTimeout(() => { sincronizando = false; }, 0);
  }
}

export function programar(ms = 5000) {
  clearTimeout(espera);
  espera = window.setTimeout(() => { void sincronizarAhora(); }, ms);
}

function marcarPendiente() {
  if (sincronizando) return;
  const st = useSync.getState();
  if (st.estado !== 'sin-configurar' && st.estado !== 'sincronizando') st.set({ estado: navigator.onLine ? 'pendiente' : 'sin-conexion' });
  programar(5000);
}

/** Montar una vez en la raíz de la app. */
export function useAutoSync() {
  useEffect(() => {
    if (!escuchando) {
      escuchando = true;
      for (const t of [db.paginas, db.espacios]) {
        t.hook('creating', () => { queueMicrotask(marcarPendiente); });
        t.hook('updating', (mods) => { if (!(Object.keys(mods).length === 1 && 'vistaEn' in mods)) queueMicrotask(marcarPendiente); });
        t.hook('deleting', () => { queueMicrotask(marcarPendiente); });
      }
    }
    void db.ajustes.get('sync-estado').then((s) => { const v = s?.valor as { ultimaSync?: number } | undefined; if (v?.ultimaSync) useSync.getState().set({ ultima: v.ultimaSync }); });
    void sincronizarAhora();
    const visible = () => { if (document.visibilityState === 'visible') programar(300); };
    const online = () => programar(300);
    const offline = () => useSync.getState().set({ estado: 'sin-conexion' });
    const cada = window.setInterval(() => { if (document.visibilityState === 'visible') void sincronizarAhora(); }, 60_000);
    // antes de cerrar, si hay algo pendiente, intentarlo (sin garantías)
    const salir = () => { if (useSync.getState().estado === 'pendiente') void sincronizarAhora(); };
    document.addEventListener('visibilitychange', visible);
    addEventListener('online', online);
    addEventListener('offline', offline);
    addEventListener('pagehide', salir);
    return () => {
      clearInterval(cada);
      document.removeEventListener('visibilitychange', visible);
      removeEventListener('online', online);
      removeEventListener('offline', offline);
      removeEventListener('pagehide', salir);
    };
  }, []);
}
