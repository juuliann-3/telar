// Conversor propio Markdown ↔ bloques (forma de bloques de BlockNote).
// Objetivo: md → bloques → md estable. Lo que no sabe representar se guarda como bloque
// `markdownRaw` con el texto original, para no perder nada.
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import type { Root, RootContent, PhrasingContent, ListItem, List } from 'mdast';

/* ---------- Tipos (compatibles con PartialBlock de BlockNote) ---------- */
export interface Styles { bold?: true; italic?: true; strike?: true; code?: true; underline?: true; textColor?: string; backgroundColor?: string }
export interface TextIC { type: 'text'; text: string; styles: Styles }
export interface LinkIC { type: 'link'; href: string; content: TextIC[] }
export interface WikiIC { type: 'wikilink'; props: { target: string; anchor: string; alias: string } }
export type Inline = TextIC | LinkIC | WikiIC;

export interface Bloque {
  type: string;
  props?: Record<string, unknown>;
  content?: Inline[];
  children?: Bloque[];
}

/* =====================================================================
   bloques → Markdown
   ===================================================================== */

function escapar(t: string): string {
  return t.replace(/([\\`*_[\]<~])/g, '\\$1');
}

function marcas(s: Styles): [string, string] {
  let a = '', b = '';
  if (s.code) return ['`', '`'];
  if (s.bold) { a += '**'; b = '**' + b; }
  if (s.italic) { a += '*'; b = '*' + b; }
  if (s.strike) { a += '~~'; b = '~~' + b; }
  if (s.underline) { a += '<u>'; b = '</u>' + b; }
  if (s.textColor && s.textColor !== 'default') { a += `<span data-color="${s.textColor}">`; b = '</span>' + b; }
  if (s.backgroundColor && s.backgroundColor !== 'default') { a += `<span data-bg="${s.backgroundColor}">`; b = '</span>' + b; }
  return [a, b];
}

function textoMd(t: TextIC): string {
  if (!t.text) return '';
  if (t.styles.code) {
    const ticks = t.text.includes('`') ? '``' : '`';
    const pad = t.text.startsWith('`') || t.text.endsWith('`') ? ' ' : '';
    return ticks + pad + t.text + pad + ticks;
  }
  const [a, b] = marcas(t.styles);
  if (!a) return escapar(t.text);
  // Los delimitadores no pueden pegarse a espacios: se sacan fuera.
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(t.text)!;
  if (!m[2]) return t.text;
  return m[1] + a + escapar(m[2]) + b + m[3];
}

export function inlineMd(c: Inline[] | undefined): string {
  if (!c) return '';
  return c
    .map((x) => {
      if (x.type === 'text') return textoMd(x);
      if (x.type === 'link') return `[${x.content.map(textoMd).join('')}](${x.href.replace(/[()\s]/g, encodeURIComponent)})`;
      const { target, anchor, alias } = x.props;
      return `[[${target}${anchor ? '#' + anchor : ''}${alias ? '|' + alias : ''}]]`;
    })
    .join('');
}

const plano = (c: Inline[] | undefined) => (c ?? []).map((x) => (x.type === 'text' ? x.text : '')).join('');

/** Proteger inicios de línea que Markdown interpretaría como bloque. */
function protegerInicio(linea: string): string {
  return linea.replace(/^(\s*)(#{1,6}\s|>|[-+]\s|\d+[.)]\s|---+\s*$|===+\s*$)/, (_, sp, x) => sp + '\\' + x);
}

function indentar(texto: string, pref: string): string {
  return texto.split('\n').map((l) => (l ? pref + l : l)).join('\n');
}

function bloqueMd(b: Bloque, numero: number): string {
  const p = b.props ?? {};
  const kids = b.children?.length ? bloquesMd(b.children) : '';
  const txt = () => inlineMd(b.content).split('\n').map(protegerInicio).join('\n');
  switch (b.type) {
    case 'heading': {
      const n = Math.min(3, Math.max(1, Number(p.level) || 1));
      return '#'.repeat(n) + ' ' + inlineMd(b.content).replace(/\n/g, ' ') + (kids ? '\n\n' + kids : '');
    }
    case 'bulletListItem':
    case 'numberedListItem':
    case 'checkListItem': {
      const marker = b.type === 'numberedListItem' ? `${numero}.` : b.type === 'checkListItem' ? `- [${p.checked ? 'x' : ' '}]` : '-';
      const pad = ' '.repeat(b.type === 'numberedListItem' ? marker.length + 1 : 2);
      const lines = inlineMd(b.content).split('\n');
      let out = `${marker} ${lines[0]}` + lines.slice(1).map((l) => '\n' + pad + l).join('');
      if (kids) out += '\n' + indentar(kids, pad);
      return out;
    }
    case 'toggleListItem':
      return `<details>\n<summary>${escapar(plano(b.content)).replace(/</g, '&lt;')}</summary>\n\n${kids}${kids ? '\n\n' : ''}</details>`;
    case 'quote':
      return indentar(txt() || '', '> ').replace(/^$/gm, '>') + (kids ? '\n\n' + kids : '');
    case 'callout': {
      const kind = String(p.kind || 'note');
      const body = txt();
      return `> [!${kind}]` + (body ? '\n' + body.split('\n').map((l) => '> ' + l).join('\n') : '') + (kids ? '\n\n' + kids : '');
    }
    case 'codeBlock': {
      const code = plano(b.content);
      const fence = code.includes('```') ? '~~~~' : '```';
      return `${fence}${p.language && p.language !== 'text' ? p.language : ''}\n${code}\n${fence}`;
    }
    case 'divider':
      return '---';
    case 'image':
      return `![${String(p.caption || p.name || '')}](${String(p.url || '')})`;
    case 'markdownRaw':
      return plano(b.content);
    case 'baseEmbed':
      return `![[${String(p.target ?? '')}]]`;
    case 'paragraph':
    default: {
      const t = txt();
      return (t || '') + (kids ? (t ? '\n\n' : '') + kids : '');
    }
  }
}

const esLista = (t: string) => t === 'bulletListItem' || t === 'numberedListItem' || t === 'checkListItem';

export function bloquesMd(bs: Bloque[]): string {
  const partes: string[] = [];
  let num = 0;
  let prev: Bloque | null = null;
  let extra = '';
  for (const b of bs) {
    // párrafo vacío = una línea en blanco extra (espaciado intencional del usuario)
    if (b.type === 'paragraph' && !plano(b.content) && !b.content?.some((x) => x.type !== 'text') && !b.children?.length) {
      if (prev) extra += '\n';
      continue;
    }
    num = b.type === 'numberedListItem' ? (prev?.type === 'numberedListItem' && !extra ? num + 1 : 1) : 0;
    // Listas compatibles seguidas: sin línea en blanco (lista "apretada")
    const apretada = !extra && prev && esLista(prev.type) && esLista(b.type) && (prev.type === b.type || (prev.type !== 'numberedListItem' && b.type !== 'numberedListItem'));
    partes.push((prev ? (apretada ? '\n' : '\n\n') + extra : '') + bloqueMd(b, num));
    extra = '';
    prev = b;
  }
  return partes.join('');
}

/* =====================================================================
   Markdown → bloques
   ===================================================================== */

const parser = unified().use(remarkParse).use(remarkGfm);

const WIKI = /(!?)\[\[([^\]\n|#]*)(?:#([^\]\n|]*))?(?:\|([^\]\n]*))?\]\]/g;

function partirWiki(text: string, styles: Styles): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of text.matchAll(WIKI)) {
    if (m[1] === '!' || (!m[2].trim() && !(m[3] ?? '').trim())) continue; // embeds como texto; [[#encabezado]] sí es enlace (dentro de la página)
    if (m.index! > last) out.push({ type: 'text', text: rest(text.slice(last, m.index)), styles: { ...styles } });
    out.push({ type: 'wikilink', props: { target: rest(m[2].trim()), anchor: rest((m[3] ?? '').trim()), alias: rest((m[4] ?? '').trim()) } });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ type: 'text', text: rest(text.slice(last)), styles: { ...styles } });
  return out;
}

let SRC = '';
const L = '\uE000', R = '\uE001';
const rest = (t: string, code = false) => t.replace(/\uE000/g, code ? '\\[' : '[').replace(/\uE001/g, code ? '\\]' : ']');

function inlines(nodes: PhrasingContent[], styles: Styles = {}, stack: Styles[] = []): Inline[] {
  const out: Inline[] = [];
  let cur: Styles = { ...styles };
  for (const n of nodes) {
    switch (n.type) {
      case 'text': out.push(...partirWiki(n.value, cur)); break;
      case 'strong': out.push(...inlines(n.children, { ...cur, bold: true })); break;
      case 'emphasis': out.push(...inlines(n.children, { ...cur, italic: true })); break;
      case 'delete': out.push(...inlines(n.children, { ...cur, strike: true })); break;
      case 'inlineCode': out.push({ type: 'text', text: rest(n.value, true), styles: { ...cur, code: true } }); break;
      case 'break': out.push({ type: 'text', text: '\n', styles: { ...cur } }); break;
      case 'link': {
        const content = inlines(n.children, cur).filter((x): x is TextIC => x.type === 'text');
        out.push({ type: 'link', href: decodeURIComponent(n.url), content: content.length ? content : [{ type: 'text', text: n.url, styles: {} }] });
        break;
      }
      case 'html': {
        const v = n.value;
        let m: RegExpExecArray | null;
        if (v === '<u>') { stack.push(cur); cur = { ...cur, underline: true }; }
        else if ((m = /^<span data-color="([\w-]+)">$/.exec(v))) { stack.push(cur); cur = { ...cur, textColor: m[1] }; }
        else if ((m = /^<span data-bg="([\w-]+)">$/.exec(v))) { stack.push(cur); cur = { ...cur, backgroundColor: m[1] }; }
        else if ((v === '</u>' || v === '</span>') && stack.length) { cur = stack.pop()!; }
        else out.push({ type: 'text', text: rest(v, true), styles: { ...cur } });
        break;
      }
      case 'image': out.push({ type: 'text', text: `![${n.alt ?? ''}](${n.url})`, styles: { ...cur } }); break;
      default: {
        // footnoteReference, linkReference, imageReference… → texto literal
        const pos = (n as { position?: { start: { offset?: number }; end: { offset?: number } } }).position;
        if (pos) out.push({ type: 'text', text: rest(SRC.slice(pos.start.offset!, pos.end.offset!), true), styles: { ...cur } });
      }
    }
  }
  return fusionar(out);
}

/** Une textos contiguos con los mismos estilos (como hace BlockNote). */
function fusionar(xs: Inline[]): Inline[] {
  const out: Inline[] = [];
  for (const x of xs) {
    const p = out[out.length - 1];
    if (x.type === 'text' && p?.type === 'text' && JSON.stringify(p.styles) === JSON.stringify(x.styles)) p.text += x.text;
    else if (!(x.type === 'text' && x.text === '')) out.push(x);
  }
  return out;
}

const raw = (src: string, n: RootContent): Bloque => ({
  type: 'markdownRaw',
  content: [{ type: 'text', text: rest(src.slice(n.position!.start.offset!, n.position!.end.offset!), true), styles: {} }],
});

function itemsLista(list: List, src: string): Bloque[] {
  return list.children.map((li: ListItem) => {
    const type = typeof li.checked === 'boolean' ? 'checkListItem' : list.ordered ? 'numberedListItem' : 'bulletListItem';
    const [first, ...rest] = li.children;
    const b: Bloque = { type, props: type === 'checkListItem' ? { checked: li.checked } : {}, content: [], children: [] };
    let restNodes = rest;
    if (first?.type === 'paragraph') b.content = inlines(first.children);
    else if (first) restNodes = li.children;
    b.children = nodos(restNodes as RootContent[], src);
    return b;
  });
}

function blockquote(n: Extract<RootContent, { type: 'blockquote' }>, src: string): Bloque {
  const first = n.children[0];
  if (first?.type === 'paragraph' && first.children[0]?.type === 'text') {
    const t = first.children[0].value;
    const m = /^\[!([\w-]+)\][+-]?[ \t]*(.*)$/m.exec(t.split('\n')[0]);
    if (m) {
      // aviso destacado: [!tipo] en la primera línea
      const resto = t.split('\n').slice(1).join('\n');
      const phr = [...(resto ? [{ ...first.children[0], value: resto } as PhrasingContent] : []), ...first.children.slice(1)];
      if (resto && phr.length === 1) phr[0] = { type: 'text', value: resto } as PhrasingContent;
      const content = inlines(m[2] ? [{ type: 'text', value: m[2] + (resto ? '\n' : '') } as PhrasingContent, ...phr] : phr);
      const others = n.children.slice(1);
      return { type: 'callout', props: { kind: m[1].toLowerCase() }, content: trimNl(content), children: nodos(others as RootContent[], src) };
    }
  }
  if (n.children.every((c) => c.type === 'paragraph')) {
    const parts: Inline[] = [];
    n.children.forEach((c, i) => {
      if (i) parts.push({ type: 'text', text: '\n\n', styles: {} });
      if (c.type === 'paragraph') parts.push(...inlines(c.children));
    });
    return { type: 'quote', content: fusionar(parts) };
  }
  return raw(src, n);
}

const trimNl = (c: Inline[]) => {
  const f = c[0];
  if (f?.type === 'text') f.text = f.text.replace(/^\n+/, '');
  return fusionar(c);
};

function nodos(ns: RootContent[], src: string): Bloque[] {
  const out: Bloque[] = [];
  for (let i = 0; i < ns.length; i++) {
    const n = ns[i];
    // líneas en blanco extra entre bloques → párrafos vacíos
    const prev = ns[i - 1];
    if (prev?.position && n.position) {
      const gap = n.position.start.line - prev.position.end.line - 2;
      for (let g = 0; g < gap; g++) out.push({ type: 'paragraph', content: [] });
    }
    switch (n.type) {
      case 'heading':
        out.push({ type: 'heading', props: { level: Math.min(3, n.depth) }, content: inlines(n.children) });
        if (n.depth > 3) out[out.length - 1] = raw(src, n);
        break;
      case 'paragraph':
        const solo = n.children.length === 1 && n.children[0].type === 'text' ? /^!\[\[([^\]\n|#]+)\]\]$/.exec(n.children[0].value.trim()) : null;
        if (solo) { out.push({ type: 'baseEmbed', props: { target: rest(solo[1].trim()) } }); break; }
        if (n.children.length === 1 && n.children[0].type === 'image') {
          const im = n.children[0];
          out.push({ type: 'image', props: { url: im.url, caption: im.alt ?? '' } });
        } else out.push({ type: 'paragraph', content: inlines(n.children) });
        break;
      case 'list': {
        // Listas sueltas (con líneas en blanco) se aceptan; se reescriben apretadas.
        out.push(...itemsLista(n, src));
        break;
      }
      case 'blockquote': out.push(blockquote(n, src)); break;
      case 'code': out.push({ type: 'codeBlock', props: { language: n.lang ?? '' }, content: n.value ? [{ type: 'text', text: rest(n.value, true), styles: {} }] : [] }); break;
      case 'thematicBreak': out.push({ type: 'divider' }); break;
      case 'html': {
        const m = /^<details>\s*\n?<summary>([\s\S]*?)<\/summary>\s*$/.exec(n.value.trim());
        if (m) {
          // buscar el </details> que cierra (contando anidados)
          let depth = 1, j = i + 1;
          for (; j < ns.length; j++) {
            const s = ns[j];
            if (s.type === 'html') {
              if (/^<details>/.test(s.value.trim())) depth++;
              if (s.value.trim() === '</details>' && --depth === 0) break;
            }
          }
          if (j < ns.length) {
            const summary = rest(m[1]).replace(/&lt;/g, '<').replace(/\\([\\`*_[\]<~])/g, '$1');
            out.push({ type: 'toggleListItem', content: summary ? [{ type: 'text', text: summary, styles: {} }] : [], children: nodos(ns.slice(i + 1, j), src) });
            i = j;
            break;
          }
        }
        out.push(raw(src, n));
        break;
      }
      default:
        out.push(raw(src, n)); // tablas, matemáticas, notas al pie, definiciones…
    }
  }
  return out;
}

export function mdBloques(md: string): Bloque[] {
  // Los corchetes escapados (\[ \]) se protegen para que no formen [[enlaces]].
  const src = md.replace(/\\\[/g, L).replace(/\\\]/g, R);
  SRC = src;
  const tree = parser.parse(src) as Root;
  const bs = nodos(tree.children, src);
  return bs.length ? bs : [{ type: 'paragraph', content: [] }];
}
