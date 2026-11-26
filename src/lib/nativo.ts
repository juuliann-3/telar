// Telar dentro de un envoltorio nativo: Tauri (escritorio: .exe, .dmg, .AppImage) o Capacitor (Android .apk).
// En el navegador nada de esto se carga (todo va con import() dinámico).
export type Plataforma = 'web' | 'tauri' | 'capacitor';

export function plataforma(): Plataforma {
  const w = globalThis as { __TAURI_INTERNALS__?: unknown; Capacitor?: { isNativePlatform?: () => boolean } };
  if (w.__TAURI_INTERNALS__) return 'tauri';
  if (w.Capacitor?.isNativePlatform?.()) return 'capacitor';
  return 'web';
}
export const esNativa = () => plataforma() !== 'web';

/** Abre una dirección externa en el navegador del sistema (en la web, en otra pestaña). */
export async function abrirFuera(url: string) {
  if (plataforma() === 'tauri') { const { openUrl } = await import('@tauri-apps/plugin-opener'); await openUrl(url); return; }
  window.open(url, '_blank', 'noopener');
}

const aBase64 = async (b: Blob) => {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Guardar un archivo (exportar .zip o .md). Web: descarga. Escritorio: «Guardar como». Android: menú de compartir. */
export async function descargar(b: Blob, nombre: string): Promise<'guardado' | 'cancelado'> {
  const p = plataforma();
  if (p === 'tauri') {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const ext = nombre.split('.').pop() ?? '';
    const ruta = await save({ defaultPath: nombre, filters: ext ? [{ name: ext.toUpperCase(), extensions: [ext] }] : [] });
    if (!ruta) return 'cancelado';
    const { writeFile } = await import('@tauri-apps/plugin-fs');
    await writeFile(ruta, new Uint8Array(await b.arrayBuffer()));
    return 'guardado';
  }
  if (p === 'capacitor') {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const { uri } = await Filesystem.writeFile({ path: nombre, data: await aBase64(b), directory: Directory.Cache });
    try { await Share.share({ title: nombre, files: [uri] }); } catch { return 'cancelado'; } // el usuario cerró el menú
    return 'guardado';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return 'guardado';
}

/** En Tauri, los enlaces externos (p. ej. los de GitHub del asistente) se abren en el navegador del sistema. */
export function enlacesExternosAlSistema() {
  if (plataforma() !== 'tauri') return;
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a) return;
    const url = new URL(a.href, location.href);
    if ((url.protocol === 'https:' || url.protocol === 'http:') && url.origin !== location.origin) { e.preventDefault(); abrirFuera(url.href); }
  }, true);
}
