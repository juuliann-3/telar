// Utilidades de rendimiento: sembrar muchos datos directamente en IndexedDB y medir.
import type { Page } from '@playwright/test';

/** Crea una base con n registros (copia el esquema de «Tareas de la web» del espacio de ejemplo). Devuelve su id. */
export async function sembrarBase(page: Page, esp: string, n: number): Promise<string> {
  return page.evaluate(({ esp, n }) => new Promise<string>((res, rej) => {
    const r = indexedDB.open('notas-hibrida');
    r.onerror = () => rej(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction('paginas', 'readwrite');
      const st = tx.objectStore('paginas');
      const g = st.getAll();
      g.onsuccess = () => {
        const modelo = g.result.find((p: { titulo: string }) => p.titulo === 'Tareas de la web');
        const ahora = Date.now();
        const baseId = 'BASEGRANDE' + ahora;
        st.put({ ...modelo, id: baseId, titulo: 'Base grande', tituloNorm: 'base grande', padreId: null, orden: 999, cuerpo: '', vistaEn: ahora, base: { ...modelo.base, vistas: modelo.base.vistas.map((v: object) => ({ ...v })) } });
        const estados = ['Por hacer', 'En curso', 'Hecho'];
        for (let i = 0; i < n; i++) {
          const d = new Date(2026, 0, 1 + (i % 365));
          st.put({ id: `${baseId}-${String(i).padStart(5, '0')}`, espacioId: esp, titulo: `Registro ${i + 1}`, tituloNorm: `registro ${i + 1}`, padreId: baseId, orden: i,
            propiedades: { estado: estados[i % 3], fecha: d.toISOString().slice(0, 10), horas: i % 9 }, cuerpo: `Texto del registro ${i + 1}`,
            esPlantilla: 0, fechaDiaria: null, favorita: 0, enPapeleraEn: null, creadoEn: ahora + i, actualizadoEn: ahora + i });
        }
      };
      tx.oncomplete = () => res(g.result.length ? 'BASEGRANDE' + '' : '');
    };
  }), { esp, n }).then(async () => page.evaluate(() => new Promise<string>((res) => {
    const r = indexedDB.open('notas-hibrida');
    r.onsuccess = () => { const g = r.result.transaction('paginas').objectStore('paginas').getAll(); g.onsuccess = () => res(g.result.find((p: { titulo: string }) => p.titulo === 'Base grande').id); };
  })));
}

/** Mide fotogramas mientras se ejecuta fn: devuelve el p95 del tiempo entre fotogramas (ms) y el peor. */
export async function medirFotogramas(page: Page, fn: () => Promise<void>) {
  await page.evaluate(() => {
    const w = window as unknown as { __f: number[]; __on: boolean };
    w.__f = []; w.__on = true;
    let t = performance.now();
    const loop = (n: number) => { w.__f.push(n - t); t = n; if (w.__on) requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  });
  await fn();
  return page.evaluate(() => {
    const w = window as unknown as { __f: number[]; __on: boolean };
    w.__on = false;
    const f = w.__f.slice(1).sort((a, b) => a - b);
    return { p95: Math.round(f[Math.floor(f.length * 0.95)] ?? 0), peor: Math.round(f[f.length - 1] ?? 0), n: f.length };
  });
}

/** Siembra n páginas normales con texto (en la raíz y anidadas de 10 en 10). */
export async function sembrarPaginas(page: Page, esp: string, n: number) {
  await page.evaluate(({ esp, n }) => new Promise<void>((res, rej) => {
    const r = indexedDB.open('notas-hibrida');
    r.onerror = () => rej(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction('paginas', 'readwrite');
      const st = tx.objectStore('paginas');
      const ahora = Date.now();
      const texto = 'Apuntes de la clase con [[enlaces]] y #etiquetas. '.repeat(30);
      for (let i = 0; i < n; i++) {
        const padre = i % 10 === 0 ? null : `PAGMUCHAS-${String(i - (i % 10)).padStart(5, '0')}`;
        st.put({ id: `PAGMUCHAS-${String(i).padStart(5, '0')}`, espacioId: esp, titulo: `Página ${i + 1}`, tituloNorm: `pagina ${i + 1}`, padreId: padre, orden: 100 + i,
          propiedades: {}, cuerpo: `# Página ${i + 1}\n\n${texto}`, esPlantilla: 0, fechaDiaria: null, favorita: 0, enPapeleraEn: null, creadoEn: ahora - i * 1000, actualizadoEn: ahora - i * 1000, vistaEn: ahora - i * 1000 });
      }
      tx.oncomplete = () => res();
    };
  }), { esp, n });
}
