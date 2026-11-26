// Enrutado por hash (GitHub Pages no reescribe rutas).
import { useSyncExternalStore } from 'react';

export type Ruta =
  | { s: 'espacios' }                                   // S01
  | { s: 'inicio'; esp: string }                        // S02 sin página
  | { s: 'pagina'; esp: string; id: string; ancla?: string } // S04 / S15 (ancla: encabezado al que saltar)
  | { s: 'grafo'; esp: string }                         // S08
  | { s: 'calendario'; esp: string }                    // S17
  | { s: 'diario'; esp: string; fecha: string }         // S18
  | { s: 'plantillas'; esp: string }                    // S19
  | { s: 'etiquetas'; esp: string; tag?: string }       // S22
  | { s: 'papelera'; esp: string }                      // S23
  | { s: 'ajustes'; esp?: string }                      // S24 / S25
  | { s: 'publicada'; slug: string }                    // S21
  | { s: 'capturar'; esp?: string }                    // F3
  | { s: 'hoy' }
  | { s: 'design' };

export function parsear(hash: string): Ruta {
  const parts = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  const [a, esp, b, c] = parts;
  if (a === 'design') return { s: 'design' };
  if (a === 'capturar') return { s: 'capturar' };
  if (a === 'hoy') return { s: 'hoy' };
  if (a === 'pub' && esp) return { s: 'publicada', slug: esp };
  if (a === 'ajustes') return { s: 'ajustes', esp };
  if (a === 'w' && esp) {
    switch (b) {
      case 'p': if (c) return parts[4] === '~' && parts[5] ? { s: 'pagina', esp, id: c, ancla: parts.slice(5).join('/') } : { s: 'pagina', esp, id: c }; break;
      case 'grafo': return { s: 'grafo', esp };
      case 'calendario': return { s: 'calendario', esp };
      case 'diario': return { s: 'diario', esp, fecha: c ?? '' };
      case 'plantillas': return { s: 'plantillas', esp };
      case 'etiquetas': return { s: 'etiquetas', esp, tag: c ? parts.slice(3).join('/') : undefined };
      case 'papelera': return { s: 'papelera', esp };
      case 'ajustes': return { s: 'ajustes', esp };
      case 'capturar': return { s: 'capturar', esp };
    }
    return { s: 'inicio', esp };
  }
  return { s: 'espacios' };
}

export function href(r: Ruta): string {
  const e = encodeURIComponent;
  switch (r.s) {
    case 'espacios': return '#/';
    case 'design': return '#/design';
    case 'hoy': return '#/hoy';
    case 'capturar': return r.esp ? `#/w/${r.esp}/capturar` : '#/capturar';
    case 'publicada': return `#/pub/${e(r.slug)}`;
    case 'ajustes': return r.esp ? `#/w/${r.esp}/ajustes` : '#/ajustes';
    case 'inicio': return `#/w/${r.esp}`;
    case 'pagina': return `#/w/${r.esp}/p/${r.id}${r.ancla ? '/~/' + e(r.ancla) : ''}`;
    case 'diario': return `#/w/${r.esp}/diario/${r.fecha}`;
    case 'etiquetas': return `#/w/${r.esp}/etiquetas${r.tag ? '/' + r.tag.split('/').map(e).join('/') : ''}`;
    default: return `#/w/${r.esp}/${r.s}`;
  }
}

export const ir = (r: Ruta) => { location.hash = href(r); };

const sub = (cb: () => void) => { addEventListener('hashchange', cb); return () => removeEventListener('hashchange', cb); };
export const useRuta = (): Ruta => {
  const h = useSyncExternalStore(sub, () => location.hash);
  return parsear(h);
};
