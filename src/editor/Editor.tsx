import '@blocknote/core/fonts/inter.css';
import '@blocknote/mantine/style.css';
import './editor.css';
import { useEffect, useMemo, useRef } from 'react';
import { es } from '@blocknote/core/locales';
import { filterSuggestionItems, insertOrUpdateBlockForSlashMenu } from '@blocknote/core';
import { BlockNoteView } from '@blocknote/mantine';
import { SuggestionMenuController, getDefaultReactSlashMenuItems, useCreateBlockNote, type DefaultReactSuggestionItem } from '@blocknote/react';
import { FilePlus2, FileText, Lightbulb, Link2, Plus, Table2 } from 'lucide-react';
import { schema, type Editor as Ed } from './schema';
import { bloquesMd, mdBloques, type Bloque } from '../data/mdblocks';
import { crearPagina } from '../data/repo';
import { crearBase } from '../data/bases';
import { db, type Pagina } from '../data/db';
import { busqueda } from '../data/search';
import { normalizar } from '../data/text';
import { useEstado, teclado } from '../lib/estado';
import { ir } from '../lib/router';

const tema = {
  colors: {
    editor: { text: 'var(--text)', background: 'var(--bg)' },
    menu: { text: 'var(--text)', background: 'var(--bg)' },
    tooltip: { text: 'var(--bg)', background: 'var(--text)' },
    hovered: { text: 'var(--text)', background: 'var(--surface-hover)' },
    selected: { text: 'var(--text)', background: 'var(--surface-active)' },
    disabled: { text: 'var(--text-muted)', background: 'var(--surface)' },
    shadow: 'var(--border)',
    border: 'var(--border)',
    sideMenu: 'var(--text-muted)',
    highlights: Object.fromEntries(['gray', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'].map((c) => [c, { text: `var(--tag-${c}-text)`, background: `var(--tag-${c}-bg)` }])),
  },
  borderRadius: 6,
  fontFamily: 'var(--font-sans)',
};

interface Props {
  pagina: Pagina;
  onCambio: (md: string) => void;
  editable?: boolean;
}

export default function Editor({ pagina, onCambio, editable = true }: Props) {
  const temaUi = useEstado((s) => s.tema);
  const oscuro = temaUi === 'oscuro' || (temaUi === 'sistema' && matchMedia('(prefers-color-scheme: dark)').matches);
  const ultimo = useRef(pagina.cuerpo);

  const editor = useCreateBlockNote(
    {
      schema,
      dictionary: { ...es, placeholders: { ...es.placeholders, default: 'Escribe, o pulsa «/» para añadir un bloque', emptyDocument: 'Empieza a escribir. Con «/» añades listas, avisos o una base' } },
      initialContent: mdBloques(pagina.cuerpo) as never,
      trailingBlock: true,
      domAttributes: { editor: { 'aria-label': `Contenido de «${pagina.titulo || 'Sin título'}»` } },
    },
    [pagina.id],
  ) as Ed;

  // Para el búfer de «página nueva»: lo tecleado antes de que el editor existiera entra por el mismo camino que el teclado
  useEffect(() => {
    teclado.escribir = (texto: string) => {
      const view = editor.prosemirrorView;
      for (const ch of texto) {
        if (ch === '\n') { view.someProp('handleKeyDown', (f) => f(view, new KeyboardEvent('keydown', { key: 'Enter' }))); continue; }
        const { from, to } = view.state.selection;
        const hecho = view.someProp('handleTextInput', (f) => f(view, from, to, ch, () => view.state.tr.insertText(ch, from, to)));
        if (!hecho) view.dispatch(view.state.tr.insertText(ch, from, to));
      }
    };
    return () => { teclado.escribir = null; };
  }, [editor]);

  // Cambios externos (renombrar reescribe enlaces, otra pestaña, sync): recargar si no es nuestro.
  useEffect(() => {
    if (pagina.cuerpo === ultimo.current) return;
    ultimo.current = pagina.cuerpo;
    editor.replaceBlocks(editor.document, mdBloques(pagina.cuerpo) as never);
  }, [pagina.cuerpo, editor]);

  const timer = useRef<number | undefined>(undefined);
  const claveBorrador = `borrador:${pagina.id}`;
  /** Copia síncrona en localStorage: si la pestaña se cierra o recarga antes de guardar en IndexedDB, no se pierde nada. */
  const guardarBorrador = () => {
    try { localStorage.setItem(claveBorrador, JSON.stringify({ md: bloquesMd(editor.document as unknown as Bloque[]), t: Date.now() })); } catch { /* sin espacio */ }
  };
  // al abrir: si quedó un borrador sin guardar de la última vez, se recupera
  useEffect(() => {
    try {
      const raw = localStorage.getItem(claveBorrador);
      if (!raw) return;
      const b = JSON.parse(raw) as { md: string; t: number };
      if (b.md !== pagina.cuerpo && b.t > pagina.actualizadoEn) {
        ultimo.current = b.md;
        editor.replaceBlocks(editor.document, mdBloques(b.md) as never);
        onCambio(b.md);
      }
      localStorage.removeItem(claveBorrador);
    } catch { /* borrador ilegible */ }
  }, [editor]); // eslint-disable-line react-hooks/exhaustive-deps
  // al ocultar o cerrar la pestaña: guardar ya
  useEffect(() => {
    const ya = () => {
      if (!timer.current) return;
      clearTimeout(timer.current); timer.current = undefined;
      const md = bloquesMd(editor.document as unknown as Bloque[]);
      if (md !== ultimo.current) { guardarBorrador(); ultimo.current = md; onCambio(md); }
    };
    const vis = () => { if (document.visibilityState === 'hidden') ya(); };
    addEventListener('pagehide', ya);
    document.addEventListener('visibilitychange', vis);
    return () => { removeEventListener('pagehide', ya); document.removeEventListener('visibilitychange', vis); };
  }, [editor]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Si el usuario escribe «[[Página]]» a mano (sin el menú), se convierte en enlace en el bloque actual. */
  const convertirEscritos = () => {
    const block = editor.getTextCursorPosition().block as unknown as Bloque;
    if (!Array.isArray(block.content) || !block.content.some((c) => c.type === 'text' && /\[\[[^\]\n]+\]\]/.test(c.text))) return;
    const nuevo: Bloque['content'] = [];
    for (const c of block.content) {
      if (c.type !== 'text') { nuevo.push(c); continue; }
      let last = 0;
      for (const m of c.text.matchAll(/\[\[([^\]\n|#]+)(?:#([^\]\n|]*))?(?:\|([^\]\n]*))?\]\]/g)) {
        if (m.index! > last) nuevo.push({ ...c, text: c.text.slice(last, m.index) });
        nuevo.push({ type: 'wikilink', props: { target: m[1].trim(), anchor: (m[2] ?? '').trim(), alias: (m[3] ?? '').trim() } });
        last = m.index! + m[0].length;
      }
      if (last < c.text.length) nuevo.push({ ...c, text: c.text.slice(last) });
    }
    editor.updateBlock(block as never, { content: nuevo } as never);
  };

  const guardar = () => {
    convertirEscritos();
    guardarBorrador();
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      const md = bloquesMd(editor.document as unknown as Bloque[]);
      ultimo.current = md;
      onCambio(md);
      try { localStorage.removeItem(claveBorrador); } catch { /* */ }
    }, 400);
  };
  // guardar lo pendiente al cambiar de página o cerrar
  useEffect(() => () => {
    if (timer.current) {
      clearTimeout(timer.current);
      const md = bloquesMd(editor.document as unknown as Bloque[]);
      if (md !== ultimo.current) onCambio(md);
    }
  }, [editor]); // eslint-disable-line react-hooks/exhaustive-deps

  const slashItems = useMemo(() => {
    // Fuera: emoji y encabezados plegables (no tienen equivalente en Markdown).
    const ajustes: Record<string, Partial<DefaultReactSuggestionItem>> = {
      'Lista de Verificación': { title: 'Lista de tareas', aliases: ['tareas', 'todo', 'pendiente', 'casilla', 'checkbox'] },
      'Lista con Viñetas': { title: 'Lista con viñetas' },
      'Lista Numerada': { title: 'Lista numerada' },
      'Lista Plegable': { title: 'Desplegable', aliases: ['toggle', 'plegable', 'details', 'ocultar'] },
      'Bloque de Código': { title: 'Código' },
    };
    const base = getDefaultReactSlashMenuItems(editor)
      .filter((i) => i.title !== 'Emoji' && !i.title.startsWith('Encabezado Plegable'))
      .map((i) => (ajustes[i.title] ? { ...i, ...ajustes[i.title], aliases: [...(i.aliases ?? []), ...(ajustes[i.title].aliases ?? [])] } : i));
    const extra: DefaultReactSuggestionItem[] = [
      {
        title: 'Aviso destacado', subtext: 'Un recuadro para resaltar algo', aliases: ['callout', 'nota', 'aviso'], group: 'Bloques básicos', icon: <Lightbulb size={18} />,
        onItemClick: () => insertOrUpdateBlockForSlashMenu(editor, { type: 'callout', props: { kind: 'tip' } } as never),
      },
      {
        title: 'Subpágina', subtext: 'Crea una página dentro de esta y la enlaza', aliases: ['pagina', 'hija', 'page'], group: 'Páginas', icon: <FilePlus2 size={18} />,
        onItemClick: async () => {
          const hija = await crearPagina({ espacioId: pagina.espacioId, padreId: pagina.id, titulo: 'Nueva página' });
          editor.insertInlineContent([{ type: 'wikilink', props: { target: hija.titulo, anchor: '', alias: '' } } as never, ' ']);
          ir({ s: 'pagina', esp: pagina.espacioId, id: hija.id });
        },
      },
      {
        title: 'Base de datos', subtext: 'Tabla, tablero o calendario dentro de esta página', aliases: ['tabla', 'database', 'base', 'tablero', 'kanban', 'calendario'], group: 'Páginas', icon: <Table2 size={18} />,
        onItemClick: async () => {
          const hermanas = await db.paginas.where('espacioId').equals(pagina.espacioId).toArray();
          let titulo = 'Base de datos';
          for (let i = 2; hermanas.some((h) => h.tituloNorm === normalizar(titulo)); i++) titulo = `Base de datos ${i}`;
          const b = await crearBase(pagina.espacioId, pagina.id, titulo);
          insertOrUpdateBlockForSlashMenu(editor, { type: 'baseEmbed', props: { target: b.titulo } } as never);
        },
      },
      {
        title: 'Enlace a página', subtext: 'Lo mismo que escribir [[', aliases: ['link', 'enlace', 'wikilink'], group: 'Páginas', icon: <Link2 size={18} />,
        onItemClick: () => editor.insertInlineContent('[['),
      },
    ];
    return [...base, ...extra];
  }, [editor, pagina.espacioId, pagina.id]);

  const enlaceItems = async (q: string): Promise<DefaultReactSuggestionItem[]> => {
    const esp = pagina.espacioId;
    let ps: Pagina[];
    if (q.trim()) {
      const hits = busqueda.buscar(esp, q, 8).map((h) => h.id);
      const porTitulo = (await db.paginas.where('espacioId').equals(esp).toArray()).filter((p) => !p.enPapeleraEn && p.titulo && p.tituloNorm.includes(normalizar(q)));
      const ids = [...new Set([...porTitulo.map((p) => p.id), ...hits])].slice(0, 8);
      ps = (await db.paginas.bulkGet(ids)).filter((p): p is Pagina => !!p && !p.enPapeleraEn && !!p.titulo);
    } else {
      ps = (await db.paginas.where('espacioId').equals(esp).toArray()).filter((p) => !p.enPapeleraEn && p.titulo && p.id !== pagina.id).sort((a, b) => (b.vistaEn ?? b.actualizadoEn) - (a.vistaEn ?? a.actualizadoEn)).slice(0, 8);
    }
    const [destino, ancla] = q.split('#');
    const items: DefaultReactSuggestionItem[] = ps.map((p) => ({
      title: p.titulo, subtext: p.esPlantilla ? 'Plantilla' : p.fechaDiaria ? 'Nota diaria' : undefined, icon: p.icono ? <span>{p.icono}</span> : <FileText size={16} />,
      onItemClick: () => editor.insertInlineContent([{ type: 'wikilink', props: { target: p.titulo, anchor: ancla ?? '', alias: '' } } as never, ' ']),
    }));
    if (destino.trim() && !ps.some((p) => p.tituloNorm === normalizar(destino))) {
      items.push({
        title: `Crear «${destino.trim()}»`, subtext: 'Página nueva en la raíz', icon: <Plus size={16} />,
        onItemClick: async () => {
          await crearPagina({ espacioId: esp, titulo: destino.trim() });
          editor.insertInlineContent([{ type: 'wikilink', props: { target: destino.trim(), anchor: ancla ?? '', alias: '' } } as never, ' ']);
        },
      });
    }
    return items;
  };

  return (
    <BlockNoteView
      editor={editor}
      editable={editable}
      theme={oscuro ? { ...tema } : { ...tema }}
      data-color-scheme={oscuro ? 'dark' : 'light'}
      slashMenu={false}
      onChange={guardar}
      className="editor-notas"
    >
      <SuggestionMenuController triggerCharacter="/" getItems={async (q) => filterSuggestionItems(slashItems, q)} />
      <SuggestionMenuController triggerCharacter="[[" getItems={enlaceItems} />
    </BlockNoteView>
  );
}
