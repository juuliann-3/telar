// Utilidades de texto puras (sin DOM ni IndexedDB) para poder testearlas.

export const normalizar = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/** [[destino#ancla|alias]] fuera de bloques y spans de código. */
export interface WikiRef { texto: string; destino: string; ancla?: string; alias?: string; embed: boolean }

const WIKI = /(!?)\[\[([^\]\n|#]*)(?:#([^\]\n|]*))?(?:\|([^\]\n]*))?\]\]/g;

export function quitarCodigo(md: string): string {
  return md
    .replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length));
}

export function extraerEnlaces(md: string): WikiRef[] {
  const src = quitarCodigo(md);
  const out: WikiRef[] = [];
  for (const m of src.matchAll(WIKI)) {
    const destino = m[2].trim();
    if (!destino) continue;
    out.push({ texto: m[0], destino, ancla: m[3]?.trim() || undefined, alias: m[4]?.trim() || undefined, embed: m[1] === '!' });
  }
  return out;
}

/** #etiqueta y #etiqueta/anidada; no cuenta encabezados ("# ") ni anclas de enlaces. */
export function extraerEtiquetas(md: string): string[] {
  const src = quitarCodigo(md).replace(WIKI, ' ').replace(/\]\([^)]*\)/g, ' ');
  const set = new Set<string>();
  for (const m of src.matchAll(/(^|[\s(,;])#([\p{L}\p{N}_][\p{L}\p{N}_\-/]*)/gu)) {
    const t = m[2].replace(/\/+$/, '');
    if (/^\d+$/.test(t)) continue; // "#1" no es etiqueta
    set.add(t);
  }
  return [...set];
}

/** Reescribe [[Viejo]], [[Viejo#x]], [[Viejo|y]] → Nuevo, sin tocar el código. */
export function renombrarEnlaces(md: string, viejo: string, nuevo: string): string {
  const v = normalizar(viejo);
  const mask = quitarCodigo(md);
  let out = '';
  let last = 0;
  for (const m of mask.matchAll(WIKI)) {
    if (normalizar(m[2]) !== v) continue;
    const i = m.index!;
    const orig = md.slice(i, i + m[0].length);
    out += md.slice(last, i) + orig.replace(/^(!?\[\[)[^\]\n|#]*/, `$1${nuevo}`);
    last = i + m[0].length;
  }
  return out + md.slice(last);
}

/** Nombre de archivo seguro (Windows, macOS, Linux, GitHub). */
export function nombreArchivo(titulo: string): string {
  const limpio = titulo.replace(/[\\/:*?"<>|#^[\]]/g, '-').replace(/\s+/g, ' ').replace(/^\.+/, '').trim();
  return limpio.slice(0, 120) || 'Sin título';
}

export function fechaISO(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Fragmento de texto alrededor de la primera coincidencia, para resultados de búsqueda y menciones. */
export function fragmento(texto: string, termino: string, radio = 50): string {
  const plano = texto.replace(/[#*_`>[\]]/g, '').replace(/\s+/g, ' ');
  const i = normalizar(plano).indexOf(normalizar(termino));
  if (i < 0) return plano.slice(0, radio * 2);
  const a = Math.max(0, i - radio);
  return (a > 0 ? '…' : '') + plano.slice(a, i + termino.length + radio) + (i + termino.length + radio < plano.length ? '…' : '');
}
