import { useState, type ReactNode } from 'react';
import {
  Copy, FilePlus2, Heading1, Heading2, List, ListTodo, Moon, Quote, Search, Sun, Table2, Trash2, Text, ToggleLeft,
  Code2, Lightbulb, CalendarDays, FileText, Inbox, Share2, Star, MoreHorizontal, Pencil,
} from 'lucide-react';
import { Button, Checkbox, IconButton, Input, Kbd, Pill, PILL_COLORS, Switch, Tooltip } from '../ui/base';
import { ContextMenu, Dialog, Menu, Popover, useToast, type MenuItem } from '../ui/overlays';
import { CommandList, CommandPalette, FloatingList, filtrar, useListKeys, type CommandItem } from '../ui/lists';
import { BlockRow, Callout, FormatToolbar, PropertyCell, PropertyRow, TagInline, TodoLine, ToggleBlock, TreeItem, WikiLink, blockText, type PropValue, type TreeNode } from '../ui/notes';
import { CalendarMonth, Card, DatePicker, EmptyState, FilterBar, ViewTabs } from '../ui/db';

const COLOR_ROLES = ['bg', 'surface', 'surface-hover', 'surface-active', 'border', 'border-input', 'text', 'text-muted', 'accent', 'accent-hover', 'accent-soft', 'on-accent', 'danger', 'success', 'warning'];

function Section({ id, title, children, note }: { id: string; title: string; children: ReactNode; note?: string }) {
  return (
    <section id={id} className="scroll-mt-16 border-t border-border py-10">
      <h2 className="text-h2">{title}</h2>
      {note && <p className="mt-1 text-sm text-text-muted">{note}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}
const Row = ({ children }: { children: ReactNode }) => <div className="flex flex-wrap items-center gap-3">{children}</div>;

const tree: TreeNode[] = [
  { id: 'inicio', title: 'Inicio', icon: '🏠' },
  { id: 'proy', title: 'Proyectos', icon: '🚀', children: [
    { id: 'web', title: 'Web personal', children: [{ id: 'ideas', title: 'Ideas sueltas' }] },
    { id: 'tfg', title: 'Trabajo de fin de grado', icon: '🎓' },
  ] },
  { id: 'lect', title: 'Lecturas', icon: '📚' },
  { id: 'vacia', title: '' },
];

const slashItems: CommandItem[] = [
  { id: 'p', label: 'Texto', group: 'Bloques básicos', icon: <Text />, hint: 'Párrafo normal' },
  { id: 'h1', label: 'Encabezado 1', group: 'Bloques básicos', icon: <Heading1 />, shortcut: '#', keywords: 'titulo h1' },
  { id: 'h2', label: 'Encabezado 2', group: 'Bloques básicos', icon: <Heading2 />, shortcut: '##', keywords: 'h2' },
  { id: 'todo', label: 'Lista de tareas', group: 'Bloques básicos', icon: <ListTodo />, shortcut: '[]', keywords: 'todo casilla' },
  { id: 'ul', label: 'Lista con viñetas', group: 'Bloques básicos', icon: <List />, shortcut: '-' },
  { id: 'tog', label: 'Desplegable', group: 'Bloques básicos', icon: <ToggleLeft />, keywords: 'toggle' },
  { id: 'q', label: 'Cita', group: 'Bloques básicos', icon: <Quote />, shortcut: '>' },
  { id: 'call', label: 'Aviso destacado', group: 'Bloques básicos', icon: <Lightbulb />, keywords: 'callout nota' },
  { id: 'code', label: 'Código', group: 'Bloques básicos', icon: <Code2 />, shortcut: '```' },
  { id: 'page', label: 'Subpágina', group: 'Páginas y datos', icon: <FilePlus2 />, keywords: 'pagina hija' },
  { id: 'db', label: 'Base de datos', group: 'Páginas y datos', icon: <Table2 />, keywords: 'tabla database' },
  { id: 'cal', label: 'Vista calendario', group: 'Páginas y datos', icon: <CalendarDays />, keywords: 'fecha' },
];

const pages: CommandItem[] = [
  { id: 'a', label: 'Ideas sueltas', hint: 'Proyectos / Web personal', icon: <FileText /> },
  { id: 'b', label: 'Lecturas', hint: 'Raíz', icon: <FileText /> },
  { id: 'c', label: 'Lista de la compra', hint: 'Casa', icon: <FileText /> },
  { id: 'd', label: 'Álgebra lineal: apuntes', hint: 'Universidad / 2º', icon: <FileText /> },
];

const props: [string, PropValue][] = [
  ['Estado', { type: 'seleccion', value: { label: 'En curso', color: 'blue' } }],
  ['Etiquetas', { type: 'multiseleccion', value: [{ label: 'web', color: 'purple' }, { label: 'personal', color: 'green' }] }],
  ['Fecha límite', { type: 'fecha', value: '2026-12-15' }],
  ['Horas', { type: 'numero', value: 12 }],
  ['Hecho', { type: 'casilla', value: false }],
  ['Enlace', { type: 'url', value: 'https://ejemplo.dev/notas' }],
  ['Proyecto', { type: 'relacion', value: ['Web personal'] }],
  ['Responsable', { type: 'texto', value: '' }],
];

const kanban: { col: string; color: 'gray' | 'blue' | 'green'; cards: string[] }[] = [
  { col: 'Por hacer', color: 'gray', cards: ['Elegir dominio', 'Escribir la página «Sobre mí»'] },
  { col: 'En curso', color: 'blue', cards: ['Diseño del sistema de notas'] },
  { col: 'Hecho', color: 'green', cards: [] },
];

export default function DesignPage() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (document.documentElement.dataset.theme as 'light' | 'dark') ?? 'light');
  const [sel, setSel] = useState('web');
  const [slashQ, setSlashQ] = useState('');
  const [linkQ, setLinkQ] = useState('álge');
  const [view, setView] = useState('t');
  const [date, setDate] = useState('2026-11-25');
  const [palette, setPalette] = useState(false);
  const [dialog, setDialog] = useState(false);
  const toast = useToast();
  const today = new Date(2026, 10, 25);

  const slashRes = filtrar(slashItems, slashQ);
  const slashKeys = useListKeys(slashRes.length, (i) => toast({ kind: 'info', text: `Insertado: ${slashRes[i].label}` }));
  const linkRes = filtrar(pages, linkQ);
  const linkKeys = useListKeys(linkRes.length + 1, () => {});

  const toggleTheme = () => {
    const t = theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = t;
    setTheme(t);
  };

  const pageMenu: MenuItem[] = [
    { label: 'Añadir a favoritos', icon: <Star /> },
    { label: 'Duplicar', icon: <Copy />, shortcut: 'Ctrl+D' },
    { label: 'Renombrar', icon: <Pencil /> },
    { label: 'Compartir', icon: <Share2 /> },
    { separator: true },
    { label: 'Mover a la papelera', icon: <Trash2 />, danger: true },
  ];

  const nav = ['colores', 'tipografia', 'botones', 'formularios', 'etiquetas', 'menus', 'arbol', 'editor', 'comandos', 'propiedades', 'bases', 'calendario', 'dialogos', 'vacios'];

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 flex h-11 items-center gap-3 border-b border-border bg-bg/90 px-6 backdrop-blur">
        <span className="font-semibold">Sistema de diseño</span>
        <nav className="hidden gap-3 overflow-x-auto text-xs text-text-muted md:flex">
          {nav.map((n) => <a key={n} href={`#${n}`} onClick={(e) => { e.preventDefault(); document.getElementById(n)?.scrollIntoView(); }} className="capitalize hover:text-text">{n}</a>)}
        </nav>
        <span className="flex-1" />
        <Tooltip content={<>Cambiar tema</>}>
          <IconButton label="Cambiar tema" onClick={toggleTheme}>{theme === 'light' ? <Moon /> : <Sun />}</IconButton>
        </Tooltip>
      </header>

      <main className="mx-auto max-w-(--layout-content-wide) px-6 pb-24">
        <div className="py-10">
          <p className="text-sm text-text-muted">Piezas base de la app de notas · tokens en replica/design/tokens.json</p>
          <h1 className="mt-2 text-title tracking-tight">Componentes</h1>
        </div>

        <Section id="colores" title="Colores por rol" note="El acento es provisional; replica-brand lo cambiará. Los nombres no cambian.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {COLOR_ROLES.map((r) => (
              <div key={r} className="overflow-hidden rounded-md border border-border">
                <div className="h-14" style={{ background: `var(--${r})` }} />
                <div className="px-2 py-1.5 font-mono text-xs">{r}</div>
              </div>
            ))}
          </div>
        </Section>

        <Section id="tipografia" title="Tipografía" note="Inter (texto), JetBrains Mono (código), Source Serif 4 (opcional para lectura). Todas abiertas.">
          <div className="flex flex-col gap-3">
            <p className={blockText.title}>Título de página 40</p>
            <p className={blockText.h1}>Encabezado 1 · 30</p>
            <p className={blockText.h2}>Encabezado 2 · 24</p>
            <p className={blockText.h3}>Encabezado 3 · 20</p>
            <p className="max-w-(--layout-content)">Texto de párrafo a 16/26. El ancho de lectura se limita a 720 px para que las líneas no pasen de unos 75 caracteres y se lean cómodas.</p>
            <p className="text-sm text-text-muted">Texto secundario 14/20 para interfaz y metadatos.</p>
            <p className="text-xs text-text-muted">Pequeño 12/16 para cabeceras de grupo y contadores.</p>
            <p className="font-serif text-lg">Variante serif para el modo lectura.</p>
          </div>
        </Section>

        <Section id="botones" title="Botones">
          <div className="flex flex-col gap-4">
            <Row>
              <Button variant="primary">Nueva página</Button>
              <Button>Compartir</Button>
              <Button variant="ghost">Cancelar</Button>
              <Button variant="danger" icon={<Trash2 className="size-4" />}>Borrar del todo</Button>
            </Row>
            <Row>
              <Button size="sm" variant="primary">Pequeño</Button>
              <Button size="md" variant="primary">Mediano</Button>
              <Button size="lg" variant="primary">Grande</Button>
              <Button variant="primary" loading>Sincronizando</Button>
              <Button disabled>Deshabilitado</Button>
            </Row>
            <Row>
              <IconButton label="Buscar"><Search /></IconButton>
              <IconButton label="Favorito" active><Star /></IconButton>
              <IconButton size="sm" label="Más"><MoreHorizontal /></IconButton>
              <span className="text-sm text-text-muted">Atajos: <Kbd>Ctrl</Kbd> <Kbd>K</Kbd></span>
            </Row>
          </div>
        </Section>

        <Section id="formularios" title="Formularios">
          <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
            <Input label="Nombre del espacio" placeholder="Mis notas" />
            <Input label="Buscar" leading={<Search />} placeholder="Escribe para buscar…" />
            <Input label="Repositorio" defaultValue="julian/notas-datos" hint="Formato usuario/repositorio" />
            <Input label="Token de GitHub" type="password" defaultValue="xxxx" error="El token no tiene permiso de escritura en este repositorio" />
            <div className="flex flex-col gap-3">
              <Switch label="Tema oscuro" checked={theme === 'dark'} onCheckedChange={toggleTheme} />
              <Switch label="Sincronizar automáticamente" defaultChecked />
              <Switch label="Desactivado" disabled />
            </div>
            <div className="flex flex-col gap-3">
              <Checkbox label="Incluir subpáginas" defaultChecked />
              <Checkbox label="Mostrar propiedades vacías" />
            </div>
          </div>
        </Section>

        <Section id="etiquetas" title="Etiquetas y opciones" note="Nueve colores para opciones de selección, todos con contraste AA en claro y oscuro.">
          <Row>
            {PILL_COLORS.map((c) => <Pill key={c} color={c}>{c}</Pill>)}
          </Row>
          <div className="mt-3"><Row><Pill color="blue" onRemove={() => {}}>quitable</Pill><Pill color="green" shape="pill">redonda</Pill></Row></div>
        </Section>

        <Section id="menus" title="Menús, popover y tooltip">
          <Row>
            <Menu trigger={<Button icon={<MoreHorizontal className="size-4" />}>Menú de página</Button>} items={pageMenu} />
            <Popover trigger={<Button>Elegir fecha</Button>}><DatePicker value={date} onChange={setDate} today={today} /></Popover>
            <ContextMenu items={pageMenu}>
              <div className="flex h-16 w-56 items-center justify-center rounded-md border border-dashed border-border-input text-sm text-text-muted">Clic derecho aquí</div>
            </ContextMenu>
            <Button variant="primary" onClick={() => toast({ kind: 'success', text: 'Página movida a la papelera', action: { label: 'Deshacer', run: () => toast({ kind: 'info', text: 'Restaurada' }) } })}>Lanzar aviso</Button>
            <Button onClick={() => toast({ kind: 'error', text: 'No se pudo sincronizar: sin conexión' })}>Aviso de error</Button>
          </Row>
        </Section>

        <Section id="arbol" title="Árbol de páginas" note="Estados: normal, seleccionada, sin título, destino al arrastrar (Ideas sueltas).">
          <div className="w-(--layout-sidebar) rounded-md bg-surface p-2">
            <div className="px-2 pb-1 text-xs font-medium text-text-muted">Páginas</div>
            <ul role="tree" aria-label="Páginas">
              {tree.map((n) => <TreeItem key={n.id} node={n} selectedId={sel} onSelect={setSel} dropTargetId="ideas" />)}
            </ul>
          </div>
        </Section>

        <Section id="editor" title="Editor de bloques" note="Pasa el ratón por un bloque para ver el asa. El editor real (BlockNote) usará estas mismas clases.">
          <div className="max-w-(--layout-content) pl-12">
            <BlockRow><p className={blockText.title}>🚀 Web personal</p></BlockRow>
            <BlockRow><p>Notas para montar mi web. Enlaza con <WikiLink>Ideas sueltas</WikiLink> y con una página que <WikiLink missing>aún no existe</WikiLink>. <TagInline>proyecto/web</TagInline></p></BlockRow>
            <BlockRow><h2 className={blockText.h2}>Pendiente</h2></BlockRow>
            <BlockRow><TodoLine done>Comprar el dominio</TodoLine></BlockRow>
            <BlockRow selected><TodoLine>Escribir la portada (bloque seleccionado)</TodoLine></BlockRow>
            <BlockRow indent={1}><TodoLine>Subtarea anidada</TodoLine></BlockRow>
            <BlockRow><ToggleBlock summary="Desplegable con detalles"><p>Contenido oculto hasta abrirlo.</p></ToggleBlock></BlockRow>
            <BlockRow><Callout>Un aviso destacado para cosas importantes.</Callout></BlockRow>
            <BlockRow><blockquote className={blockText.quote}>Una cita para guardar ideas de otros.</blockquote></BlockRow>
            <BlockRow><pre className={blockText.code}>{'const nota = await crearPagina({ titulo: "Hola" });'}</pre></BlockRow>
            <div className="mt-4"><FormatToolbar /></div>
          </div>
        </Section>

        <Section id="comandos" title="Menú /, enlaces [[ ]] y paleta" note="Escribe en las cajas y usa ↑ ↓ Enter. Las búsquedas ignoran tildes.">
          <div className="flex flex-wrap items-start gap-8">
            <div className="flex flex-col gap-2">
              <input value={slashQ} onChange={(e) => { setSlashQ(e.target.value); slashKeys.setActive(0); }} onKeyDown={slashKeys.onKeyDown}
                placeholder="/ escribe un tipo de bloque" aria-label="Filtro del menú de bloques" className="h-8 w-72 rounded-md border border-border-input bg-bg px-2.5 text-sm" />
              <FloatingList title="Bloques">
                <CommandList items={slashItems} query={slashQ} activeIndex={slashKeys.active} onActiveChange={slashKeys.setActive} listId="slash"
                  onSelect={(i) => toast({ kind: 'info', text: `Insertado: ${i.label}` })} empty="Ningún bloque se llama así" />
              </FloatingList>
            </div>
            <div className="flex flex-col gap-2">
              <input value={linkQ} onChange={(e) => { setLinkQ(e.target.value); linkKeys.setActive(0); }} onKeyDown={linkKeys.onKeyDown}
                placeholder="[[ nombre de página" aria-label="Filtro de enlaces" className="h-8 w-72 rounded-md border border-border-input bg-bg px-2.5 text-sm" />
              <FloatingList title="Enlazar a página">
                <CommandList items={pages} query={linkQ} activeIndex={linkKeys.active} onActiveChange={linkKeys.setActive} listId="link"
                  onSelect={(i) => toast({ kind: 'info', text: `Enlace a ${i.label}` })} footerCreate={linkQ ? `Crear página «${linkQ}»` : undefined} />
              </FloatingList>
            </div>
            <div className="flex flex-col gap-2">
              <Button icon={<Search className="size-4" />} onClick={() => setPalette(true)}>Abrir búsqueda <Kbd>Ctrl K</Kbd></Button>
              <CommandPalette open={palette} onOpenChange={setPalette} items={pages} placeholder="Buscar o crear página…"
                onSelect={(i) => toast({ kind: 'info', text: `Abrir ${i.label}` })} onCreate={(q) => toast({ kind: 'success', text: `Creada «${q}»` })} />
            </div>
          </div>
        </Section>

        <Section id="propiedades" title="Propiedades">
          <div className="max-w-(--layout-content) flex flex-col gap-0.5">
            {props.map(([n, p]) => <PropertyRow key={n} name={n} p={p} />)}
            <button className="mt-1 h-7 w-fit rounded-sm px-1.5 text-sm text-text-muted hover:bg-surface-hover">+ Añadir propiedad</button>
          </div>
          <div className="mt-4 w-64"><PropertyCell p={{ type: 'numero', value: null }} invalid /><p className="mt-1 text-xs text-danger">Celda con valor no válido</p></div>
        </Section>

        <Section id="bases" title="Bases de datos">
          <ViewTabs active={view} onChange={setView} views={[{ id: 't', name: 'Tabla', type: 'tabla' }, { id: 'k', name: 'Tablero', type: 'tablero' }, { id: 'g', name: 'Galería', type: 'galeria' }]} />
          <FilterBar filters={['Estado no es Hecho']} sorts={['Fecha ↑']} />
          {view === 't' && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <thead>
                  <tr className="border-y border-border text-left text-text-muted">
                    {['Nombre', 'Estado', 'Fecha límite', 'Horas', 'Hecho'].map((h) => <th key={h} className="h-8 border-r border-border px-2 font-normal last:border-r-0">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {[['Elegir dominio', 'gray', 'Por hacer', '2026-12-01', 1, false], ['Diseño del sistema de notas', 'blue', 'En curso', '2026-11-28', 6, false], ['Comprar el dominio', 'green', 'Hecho', '2026-11-20', 0.5, true]].map((r) => (
                    <tr key={r[0] as string} className="border-b border-border hover:bg-surface">
                      <td className="border-r border-border px-2 font-medium">{r[0] as string}</td>
                      <td className="border-r border-border p-0.5"><PropertyCell p={{ type: 'seleccion', value: { label: r[2] as string, color: r[1] as 'gray' } }} /></td>
                      <td className="border-r border-border p-0.5"><PropertyCell p={{ type: 'fecha', value: r[3] as string }} /></td>
                      <td className="border-r border-border p-0.5"><PropertyCell inTable p={{ type: 'numero', value: r[4] as number }} /></td>
                      <td className="p-0.5"><PropertyCell p={{ type: 'casilla', value: r[5] as boolean }} /></td>
                    </tr>
                  ))}
                  <tr><td colSpan={5}><button className="h-8 w-full px-2 text-left text-text-muted hover:bg-surface-hover">+ Nueva fila</button></td></tr>
                </tbody>
              </table>
            </div>
          )}
          {view === 'k' && (
            <div className="flex gap-3 overflow-x-auto pb-2">
              {kanban.map((c) => (
                <div key={c.col} className="flex w-64 shrink-0 flex-col gap-2 rounded-md bg-surface p-2">
                  <div className="flex items-center gap-2"><Pill color={c.color}>{c.col}</Pill><span className="text-xs text-text-muted">{c.cards.length}</span></div>
                  {c.cards.map((t, i) => <Card key={t} title={t} dragging={c.col === 'Por hacer' && i === 1}><Pill color="purple">web</Pill></Card>)}
                  {c.cards.length === 0 && <p className="px-1 py-3 text-center text-xs text-text-muted">Suelta aquí una tarjeta</p>}
                  <button className="h-7 rounded-sm px-1 text-left text-sm text-text-muted hover:bg-surface-hover">+ Nueva</button>
                </div>
              ))}
            </div>
          )}
          {view === 'g' && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {['Montaña', 'Mar', 'Ciudad', 'Sin portada'].map((t, i) => (
                <Card key={t} title={t} cover={i < 3 ? ['linear-gradient(135deg,#8fb4ff,#c9b6ff)', 'linear-gradient(135deg,#7fd1c0,#9bc4ff)', 'linear-gradient(135deg,#f4b183,#f7d77c)'][i] : undefined}>
                  <span className="text-xs text-text-muted">Viaje · 2026</span>
                </Card>
              ))}
            </div>
          )}
        </Section>

        <Section id="calendario" title="Calendario" note="La semana empieza en lunes. Día con más elementos de los que caben: «+N más».">
          <div className="mb-3 flex items-center gap-2">
            <span className="text-h3 capitalize">noviembre 2026</span>
            <span className="flex-1" />
            <Button size="sm">Hoy</Button>
            <div className="flex rounded-md border border-border p-0.5 text-sm">
              {['Mes', 'Semana', 'Día'].map((m, i) => <button key={m} className={i === 0 ? 'rounded-sm bg-surface-active px-2 py-0.5' : 'px-2 py-0.5 text-text-muted'}>{m}</button>)}
            </div>
          </div>
          <CalendarMonth year={2026} month={10} today={today} events={[
            { date: '2026-11-25', title: 'Nota diaria' }, { date: '2026-11-25', title: 'Entrega de prácticas' },
            { date: '2026-11-28', title: 'Diseño del sistema' }, { date: '2026-11-20', title: 'Comprar el dominio' },
            { date: '2026-11-12', title: 'Examen' }, { date: '2026-11-12', title: 'Tutoría' }, { date: '2026-11-12', title: 'Cumpleaños' }, { date: '2026-11-12', title: 'Cena' },
          ]} />
        </Section>

        <Section id="dialogos" title="Diálogos y panel lateral">
          <Row>
            <Dialog trigger={<Button>Compartir página</Button>} title="Publicar en la web" description="Cualquiera con el enlace podrá leer esta página."
              footer={<><Button variant="ghost">Cancelar</Button><Button variant="primary">Publicar</Button></>}>
              <div className="flex flex-col gap-3">
                <Switch label="Publicar esta página" defaultChecked />
                <Checkbox label="Incluir subpáginas" />
                <Input label="Enlace" readOnly value="https://julian.github.io/notas-publicadas/web-personal" />
                <p className="text-xs text-warning">El repositorio público guarda el historial: despublicar no borra versiones antiguas.</p>
              </div>
            </Dialog>
            <Button onClick={() => setDialog(true)}>Abrir registro en panel</Button>
            <Dialog side open={dialog} onOpenChange={setDialog} title="Diseño del sistema de notas">
              <div className="mx-auto max-w-(--layout-content)">
                <p className={blockText.title}>Diseño del sistema de notas</p>
                <div className="my-4 flex flex-col gap-0.5">{props.slice(0, 4).map(([n, p]) => <PropertyRow key={n} name={n} p={p} />)}</div>
                <p>El registro de una base se abre como una página normal: propiedades arriba, bloques debajo.</p>
              </div>
            </Dialog>
          </Row>
        </Section>

        <Section id="vacios" title="Estados vacíos">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-md border border-border"><EmptyState icon={<FileText />} title="Página en blanco" text="Empieza a escribir, pulsa / para insertar bloques o usa una plantilla." action={<Button size="sm">Usar plantilla</Button>} /></div>
            <div className="rounded-md border border-border"><EmptyState icon={<Table2 />} title="Esta base está vacía" text="Añade la primera fila para empezar." action={<Button size="sm" variant="primary">+ Nueva fila</Button>} /></div>
            <div className="rounded-md border border-border"><EmptyState icon={<Inbox />} title="La papelera está vacía" text="Lo que borres se queda aquí 30 días." /></div>
          </div>
        </Section>
      </main>
    </div>
  );
}
