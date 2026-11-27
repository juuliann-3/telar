// S20/S21 Publicar: la página se convierte en HTML estático y saneado, y se sube al repo público (GitHub Pages).
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeSanitize from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import { db, type ID, type Pagina } from '../data/db';
import { descendientes } from '../data/repo';
import { normalizar } from '../data/text';
import { GitHub } from './github';
import { leerConfig, publicacionesValidas } from './motor';

export interface Publicacion { paginaId: ID; slug: string; titulo: string; subpaginas: boolean; publicadaEn: number; por?: ID }

// Se valida también al leer: lo guardado antes de esta comprobación puede venir del repo sin revisar.
export const leerPublicaciones = async (): Promise<Publicacion[]> => publicacionesValidas((await db.ajustes.get('publicaciones'))?.valor);
const guardarPublicaciones = (v: Publicacion[]) => db.ajustes.put({ clave: 'publicaciones', valor: v });

export const slugDe = (p: Pagina) => `${normalizar(p.titulo || 'pagina').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'pagina'}-${p.id.slice(-6).toLowerCase()}`;

export function urlPublica(repoPublico: string, slug?: string): string {
  const [owner, repo] = repoPublico.split('/');
  const base = repo.toLowerCase() === `${owner.toLowerCase()}.github.io` ? `https://${owner}.github.io/` : `https://${owner}.github.io/${repo}/`;
  return slug ? `${base}p/${slug}/` : base;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const NOMBRE_AVISO: Record<string, string> = { note: 'Nota', tip: 'Consejo', info: 'Información', warning: 'Atención' };

/** Markdown de la página → HTML saneado. Los [[enlaces]] solo son enlaces si la página destino también está publicada. */
export async function renderizar(md: string, slugPorTitulo: Map<string, string>): Promise<string> {
  const pre = md
    .replace(/(!?)\[\[([^\]\n|#]+)(?:#([^\]\n|]*))?(?:\|([^\]\n]*))?\]\]/g, (_, embed: string, t: string, _a: string, alias: string) => {
      if (embed) return '';
      const texto = (alias || t).trim();
      const slug = slugPorTitulo.get(normalizar(t));
      return slug ? `[${texto}](../${slug}/)` : texto;
    })
    .replace(/^> \[!([\w-]+)\][+-]?[ \t]*(.*)$/gm, (_, k: string, t: string) => `> **${NOMBRE_AVISO[k.toLowerCase()] ?? k}**${t ? ' ' + t : ''}`)
    .replace(/^<details>\s*\n<summary>([\s\S]*?)<\/summary>/gm, (_, s: string) => `**${s.trim()}**`)
    .replace(/^<\/details>\s*$/gm, '')
    .replace(/<\/?(span|u)[^>]*>/g, '');
  const f = await unified().use(remarkParse).use(remarkGfm).use(remarkRehype).use(rehypeSanitize).use(rehypeStringify).process(pre);
  return String(f);
}

const CSS = `:root{--bg:#fff;--surface:#f7f7f5;--border:#e6e5e1;--text:#1f1f1d;--muted:#5f5e5a;--accent:#0b6b6b}
@media (prefers-color-scheme:dark){:root{--bg:#1b1b1d;--surface:#222225;--border:#36363b;--text:#e9e9e6;--muted:#a8a8a3;--accent:#5fd0c7}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.65 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:720px;margin:0 auto;padding:64px 20px 96px}h1.t{font-size:40px;line-height:1.2;letter-spacing:-.01em;margin:8px 0 4px}
.icono{font-size:48px;line-height:1}.meta{color:var(--muted);font-size:14px;margin-bottom:32px}
h1{font-size:30px;margin:1.6em 0 .4em}h2{font-size:24px;margin:1.4em 0 .4em}h3{font-size:20px;margin:1.2em 0 .3em}
a{color:var(--accent)}blockquote{margin:1em 0;padding:12px 16px;background:var(--surface);border-radius:6px;border:0}
blockquote p{margin:.2em 0}code{font-family:"JetBrains Mono",ui-monospace,Menlo,monospace;font-size:.9em;background:var(--surface);padding:0 4px;border-radius:3px}
pre{background:var(--surface);padding:16px;border-radius:6px;overflow:auto}pre code{padding:0}img{max-width:100%;border-radius:6px}
table{border-collapse:collapse}td,th{border:1px solid var(--border);padding:4px 8px}hr{border:0;border-top:1px solid var(--border);margin:2em 0}
li.task-list-item{list-style:none;margin-left:-1.4em}footer{margin-top:64px;padding-top:16px;border-top:1px solid var(--border);color:var(--muted);font-size:13px}
ul.indice{padding:0;list-style:none}ul.indice li{padding:8px 0;border-bottom:1px solid var(--border)}`;

function plantilla(titulo: string, cuerpo: string, extra = ''): string {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="robots" content="noindex"><title>${esc(titulo)}</title><style>${CSS}</style></head>
<body><main>${extra}${cuerpo}<footer>Publicado desde mis notas</footer></main></body></html>
`;
}

async function cliente(): Promise<{ gh: GitHub; repoPublico: string }> {
  const cfg = await leerConfig();
  if (!cfg?.publico) throw new Error('Configura el repositorio público en Ajustes para poder publicar');
  const gh = new GitHub(cfg.token, cfg.publico);
  const info = await gh.comprobar();
  if (info.privado) throw new Error('El repositorio de publicación es privado: GitHub Pages gratis necesita un repositorio público');
  if (!info.escritura) throw new Error('El token no puede escribir en el repositorio de publicación');
  return { gh, repoPublico: cfg.publico };
}

async function subirIndice(gh: GitHub, pubs: Publicacion[]) {
  const lista = pubs.filter((p) => !p.por).sort((a, b) => b.publicadaEn - a.publicadaEn)
    .map((p) => `<li><a href="p/${esc(p.slug)}/">${esc(p.titulo || 'Sin título')}</a></li>`).join('');
  await gh.ponerArchivo('index.html', plantilla('Páginas publicadas', `<h1 class="t">Páginas publicadas</h1><ul class="indice">${lista || '<li>Nada publicado todavía.</li>'}</ul>`), 'Actualiza el índice');
}

/** Publica (o republica) la página y, si se pide, sus subpáginas. Devuelve la URL. */
export async function publicar(paginaId: ID, subpaginas: boolean): Promise<string> {
  const p = await db.paginas.get(paginaId);
  if (!p || p.enPapeleraEn) throw new Error('La página no existe o está en la papelera');
  const { gh, repoPublico } = await cliente();
  const lote = [p, ...(subpaginas ? (await descendientes(p.id)).filter((d) => !d.enPapeleraEn) : [])];
  let pubs = (await leerPublicaciones()).filter((x) => x.paginaId !== p.id && x.por !== p.id);
  const ahora = Date.now();
  for (const q of lote) pubs.push({ paginaId: q.id, slug: slugDe(q), titulo: q.titulo, subpaginas: q.id === p.id ? subpaginas : false, publicadaEn: ahora, ...(q.id !== p.id ? { por: p.id } : {}) });
  const slugPorTitulo = new Map(pubs.map((x) => [normalizar(x.titulo), x.slug]));
  for (const q of lote) {
    const html = await renderizar(q.cuerpo, slugPorTitulo);
    const cab = `${q.icono ? `<div class="icono">${esc(q.icono)}</div>` : ''}<h1 class="t">${esc(q.titulo || 'Sin título')}</h1><div class="meta">Actualizada el ${new Date(q.actualizadoEn).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}</div>`;
    await gh.ponerArchivo(`p/${slugDe(q)}/index.html`, plantilla(q.titulo || 'Sin título', html, cab), `Publica «${q.titulo || 'Sin título'}»`);
  }
  await subirIndice(gh, pubs);
  pubs = pubs.map((x) => ({ ...x }));
  await guardarPublicaciones(pubs);
  return urlPublica(repoPublico, slugDe(p));
}

export async function despublicar(paginaId: ID): Promise<void> {
  const { gh } = await cliente();
  const pubs = await leerPublicaciones();
  const quitar = pubs.filter((x) => x.paginaId === paginaId || x.por === paginaId);
  for (const x of quitar) await gh.borrarArchivo(`p/${x.slug}/index.html`, `Despublica «${x.titulo}»`);
  const quedan = pubs.filter((x) => !quitar.includes(x));
  await subirIndice(gh, quedan);
  await guardarPublicaciones(quedan);
}
