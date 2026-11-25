import { BlockNoteSchema, createHeadingBlockSpec, defaultBlockSpecs, defaultInlineContentSpecs } from '@blocknote/core';
import { createReactBlockSpec, createReactInlineContentSpec } from '@blocknote/react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Info, Lightbulb, StickyNote, FileCode2 } from 'lucide-react';
import { actual } from '../lib/estado';
import { ir } from '../lib/router';
import { buscarPorTitulo, resolverEnlace } from '../data/repo';

/* ---------- [[enlace]] en línea ---------- */
function WikiLinkView({ target, anchor, alias }: { target: string; anchor: string; alias: string }) {
  const esp = actual.espacioId;
  const destino = useLiveQuery(() => (esp ? buscarPorTitulo(esp, target).then((p) => p ?? null) : null), [esp, target]);
  const missing = destino === null;
  const abrir = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const p = destino ?? (await resolverEnlace(esp, target));
    ir({ s: 'pagina', esp, id: p.id });
  };
  return (
    <a
      href="#"
      onClick={abrir}
      data-wikilink={target}
      title={missing ? `«${target}» no existe todavía: clic para crearla` : target + (anchor ? ` › ${anchor}` : '')}
      className={missing ? 'wikilink wikilink-missing' : 'wikilink'}
    >
      {alias || target + (anchor ? ` › ${anchor}` : '')}
    </a>
  );
}

export const WikiLink = createReactInlineContentSpec(
  { type: 'wikilink', propSchema: { target: { default: '' }, anchor: { default: '' }, alias: { default: '' } }, content: 'none' },
  { render: ({ inlineContent }) => <WikiLinkView {...inlineContent.props} /> },
);

/* ---------- Aviso destacado (> [!tipo]) ---------- */
const KINDS: Record<string, { icon: React.ReactNode; cls: string; nombre: string }> = {
  note: { icon: <StickyNote />, cls: 'callout-note', nombre: 'Nota' },
  tip: { icon: <Lightbulb />, cls: 'callout-tip', nombre: 'Consejo' },
  info: { icon: <Info />, cls: 'callout-info', nombre: 'Información' },
  warning: { icon: <AlertTriangle />, cls: 'callout-warning', nombre: 'Atención' },
};

export const Callout = createReactBlockSpec(
  { type: 'callout', propSchema: { kind: { default: 'note' } }, content: 'inline' },
  {
    render: ({ block, editor, contentRef }) => {
      const k = KINDS[block.props.kind] ?? KINDS.note;
      const orden = Object.keys(KINDS);
      return (
        <div className={`callout ${k.cls}`}>
          <button
            contentEditable={false}
            className="callout-icon"
            aria-label={`Tipo de aviso: ${k.nombre}. Cambiar`}
            title={`${k.nombre} (clic para cambiar)`}
            onClick={() => editor.updateBlock(block, { props: { kind: orden[(orden.indexOf(block.props.kind) + 1) % orden.length] } })}
          >
            {k.icon}
          </button>
          <div className="callout-body" ref={contentRef} />
        </div>
      );
    },
  },
);

/* ---------- Markdown en bruto: lo que el editor no sabe representar ---------- */
export const MarkdownRaw = createReactBlockSpec(
  { type: 'markdownRaw', propSchema: {}, content: 'inline' },
  {
    render: ({ contentRef }) => (
      <div className="md-raw" title="Markdown que se guarda tal cual">
        <span contentEditable={false} className="md-raw-tag"><FileCode2 /> Markdown</span>
        <pre ref={contentRef} />
      </div>
    ),
  },
);

const { audio: _a, video: _v, file: _f, table: _t, heading: _h, ...bloquesBase } = defaultBlockSpecs;
void _a; void _v; void _f; void _t; void _h;

export const schema = BlockNoteSchema.create({
  blockSpecs: {
    ...bloquesBase,
    heading: createHeadingBlockSpec({ levels: [1, 2, 3] }),
    callout: Callout(),
    markdownRaw: MarkdownRaw(),
  },
  inlineContentSpecs: { ...defaultInlineContentSpecs, wikilink: WikiLink },
});

export type Editor = typeof schema.BlockNoteEditor;
export const CALLOUT_KINDS = KINDS;
