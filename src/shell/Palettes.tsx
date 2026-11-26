// S09 Buscador (Ctrl K / Ctrl O) y S10 Paleta de comandos (Ctrl P).
import { useEffect, useId, useState } from 'react';
import * as DialogP from '@radix-ui/react-dialog';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CalendarDays, Download, FilePlus2, FileStack, FileText, Hash, Moon, Network, PanelLeft, PanelRight, Search, Settings, Star, Sun, Trash2, LayoutGrid, PenLine } from 'lucide-react';
import { db, type ID, type Pagina } from '../data/db';
import { abrirDiaria, actualizarPagina, aPapelera, crearPagina, exportarZip } from '../data/repo';
import { crearBase } from '../data/bases';
import { busqueda } from '../data/search';
import { fragmento, normalizar } from '../data/text';
import { CommandList, CommandPalette, useListKeys, type CommandItem } from '../ui/lists';
import { Kbd } from '../ui/base';
import { useEstado } from '../lib/estado';
import { ir } from '../lib/router';

export function Buscador({ esp }: { esp: ID }) {
  const { buscador: open, setBuscador } = useEstado();
  const [q, setQ] = useState('');
  const listId = useId();
  const paginas = useLiveQuery(() => (open ? db.paginas.where('espacioId').equals(esp).toArray() : []), [esp, open]) ?? [];
  const vivas = paginas.filter((p) => !p.enPapeleraEn);

  // filtros: tag:x  path:x (en el título de antepasados)
  const tagM = /(?:^|\s)tag:#?(\S+)/.exec(q);
  const texto = q.replace(/(?:^|\s)tag:#?\S+/, '').trim();
  let resultados: Pagina[];
  if (!q.trim()) {
    resultados = [...vivas].sort((a, b) => (b.vistaEn ?? b.actualizadoEn) - (a.vistaEn ?? a.actualizadoEn)).slice(0, 8);
  } else {
    if (!busqueda.listo(esp)) busqueda.construir(esp, vivas); // si se busca antes de que el índice en segundo plano esté completo
    const porId = new Map(vivas.map((p) => [p.id, p]));
    const exactos = vivas.filter((p) => texto && p.tituloNorm.includes(normalizar(texto)));
    const hits = texto ? busqueda.buscar(esp, texto, 30).map((h) => porId.get(h.id)).filter((p): p is Pagina => !!p) : vivas;
    resultados = [...new Map([...exactos, ...hits].map((p) => [p.id, p])).values()];
    if (tagM) {
      const t = normalizar(tagM[1]);
      resultados = resultados.filter((p) => {
        const tags = [...(p.cuerpo.match(/#[\p{L}\p{N}_\-/]+/gu) ?? []).map((x) => x.slice(1)), ...((p.propiedades.tags as string[]) ?? [])];
        return tags.some((x) => normalizar(String(x)).startsWith(t));
      });
    }
    resultados = resultados.slice(0, 30);
  }
  const ruta = (p: Pagina) => {
    const porId = new Map(vivas.map((x) => [x.id, x]));
    const partes: string[] = [];
    let cur = p.padreId ? porId.get(p.padreId) : undefined;
    while (cur) { partes.unshift(cur.titulo || 'Sin título'); cur = cur.padreId ? porId.get(cur.padreId) : undefined; }
    return p.esPlantilla ? 'Plantillas' : p.fechaDiaria ? 'Diario' : partes.join(' / ');
  };
  const items: CommandItem[] = resultados.map((p) => ({
    id: p.id,
    label: p.titulo || 'Sin título',
    icon: p.icono ? <span className="text-sm leading-none">{p.icono}</span> : <FileText />,
    hint: texto && !p.tituloNorm.includes(normalizar(texto)) ? fragmento(p.cuerpo, texto.split(/\s+/)[0], 40) : ruta(p) || undefined,
    group: q.trim() ? undefined : 'Recientes',
  }));
  const crearTxt = texto && !vivas.some((p) => p.tituloNorm === normalizar(texto)) ? `Crear página «${texto}»` : undefined;
  const total = items.length + (crearTxt ? 1 : 0);
  const cerrar = () => { setBuscador(false); setQ(''); };
  const abrir = (id: ID) => { ir({ s: 'pagina', esp, id }); cerrar(); };
  const crear = async () => { const p = await crearPagina({ espacioId: esp, titulo: texto }); abrir(p.id); };
  const keys = useListKeys(total, (i) => (i < items.length ? abrir(items[i].id) : crearTxt && crear()), cerrar);
  useEffect(() => keys.setActive(0), [q]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <DialogP.Root open={open} onOpenChange={(o) => (o ? setBuscador(true) : cerrar())}>
      <DialogP.Portal>
        <DialogP.Overlay className="anim-fade fixed inset-0 z-40 bg-overlay/30" />
        <DialogP.Content className="anim-pop fixed left-1/2 top-[12vh] z-50 w-[min(640px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-lg border border-border bg-bg shadow-modal" aria-describedby={undefined}>
          <DialogP.Title className="sr-only">Buscar páginas</DialogP.Title>
          <div className="flex h-12 items-center gap-2 border-b border-border px-4">
            <Search className="size-4 text-text-muted" />
            <input
              autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={keys.onKeyDown}
              placeholder="Buscar en todas las páginas…  (tag:proyecto para filtrar)"
              role="combobox" aria-expanded aria-controls={listId} aria-activedescendant={`${listId}-${keys.active}`}
              className="flex-1 bg-transparent text-base outline-none placeholder:text-text-muted focus-visible:outline-none"
            />
            <Kbd>Esc</Kbd>
          </div>
          <CommandList listId={listId} items={items} query="" activeIndex={keys.active} onActiveChange={keys.setActive}
            onSelect={(i) => abrir(i.id)} footerCreate={crearTxt} onCreate={crear}
            empty={q.trim() ? 'No hay nada con ese nombre. Puedes crear la página con ese título.' : 'Todavía no hay páginas.'} />
          <div className="flex flex-wrap gap-4 border-t border-border px-4 py-2 text-xs text-text-muted">
            <span><Kbd>↑</Kbd> <Kbd>↓</Kbd> moverse</span><span><Kbd>↵</Kbd> abrir</span><span><Kbd>Ctrl P</Kbd> comandos</span>
          </div>
        </DialogP.Content>
      </DialogP.Portal>
    </DialogP.Root>
  );
}

export function Comandos({ esp, paginaActual }: { esp: ID; paginaActual?: Pagina }) {
  const { comandos: open, setComandos, tema, setTema, alternarBarra, alternarPanel, setBuscador } = useEstado();
  const nueva = async () => { const p = await crearPagina({ espacioId: esp }); ir({ s: 'pagina', esp, id: p.id }); };
  const cmds: (CommandItem & { run: () => void })[] = [
    { id: 'nueva', label: 'Nueva página', group: 'Páginas', icon: <FilePlus2 />, shortcut: 'Alt N', run: nueva },
    { id: 'base', label: 'Nueva base de datos', group: 'Páginas', icon: <LayoutGrid />, keywords: 'tabla tablero kanban database', run: async () => { const b = await crearBase(esp, null); ir({ s: 'pagina', esp, id: b.id }); } },
    { id: 'buscar', label: 'Buscar páginas', group: 'Páginas', icon: <Search />, shortcut: 'Ctrl K', run: () => setTimeout(() => setBuscador(true), 50) },
    { id: 'apuntar', label: 'Apuntar algo rápido', group: 'Páginas', icon: <PenLine />, keywords: 'captura nota rapida inbox', run: () => ir({ s: 'capturar', esp }) },
    { id: 'hoy', label: 'Abrir la nota de hoy', group: 'Páginas', icon: <Sun />, keywords: 'diaria diario', run: async () => { const p = await abrirDiaria(esp); ir({ s: 'pagina', esp, id: p.id }); } },
    ...(paginaActual ? [
      { id: 'fav', label: paginaActual.favorita ? 'Quitar de favoritos' : 'Añadir a favoritos', group: 'Esta página', icon: <Star />, run: () => actualizarPagina(paginaActual.id, { favorita: paginaActual.favorita ? 0 : 1 }) },
      { id: 'sub', label: 'Nueva subpágina', group: 'Esta página', icon: <FilePlus2 />, run: async () => { const p = await crearPagina({ espacioId: esp, padreId: paginaActual.id }); ir({ s: 'pagina', esp, id: p.id }); } },
      { id: 'papelera', label: 'Mover a la papelera', group: 'Esta página', icon: <Trash2 />, run: async () => { await aPapelera(paginaActual.id); ir({ s: 'inicio', esp }); } },
    ] : []),
    { id: 'cal', label: 'Ir al calendario', group: 'Ir a', icon: <CalendarDays />, run: () => ir({ s: 'calendario', esp }) },
    { id: 'grafo', label: 'Ir al grafo', group: 'Ir a', icon: <Network />, run: () => ir({ s: 'grafo', esp }) },
    { id: 'tags', label: 'Ir a etiquetas', group: 'Ir a', icon: <Hash />, run: () => ir({ s: 'etiquetas', esp }) },
    { id: 'plant', label: 'Ir a plantillas', group: 'Ir a', icon: <FileStack />, run: () => ir({ s: 'plantillas', esp }) },
    { id: 'pap', label: 'Ir a la papelera', group: 'Ir a', icon: <Trash2 />, run: () => ir({ s: 'papelera', esp }) },
    { id: 'esp', label: 'Cambiar de espacio', group: 'Ir a', icon: <LayoutGrid />, run: () => ir({ s: 'espacios' }) },
    { id: 'ajustes', label: 'Abrir ajustes', group: 'Ir a', icon: <Settings />, run: () => ir({ s: 'ajustes', esp }) },
    { id: 'tema', label: tema === 'oscuro' ? 'Usar tema claro' : 'Usar tema oscuro', group: 'Vista', icon: tema === 'oscuro' ? <Sun /> : <Moon />, keywords: 'modo noche', run: () => setTema(tema === 'oscuro' ? 'claro' : 'oscuro') },
    { id: 'barra', label: 'Mostrar u ocultar barra lateral', group: 'Vista', icon: <PanelLeft />, shortcut: 'Ctrl \\', run: alternarBarra },
    { id: 'panel', label: 'Mostrar u ocultar panel de enlaces', group: 'Vista', icon: <PanelRight />, run: alternarPanel },
    { id: 'zip', label: 'Exportar espacio a .zip', group: 'Datos', icon: <Download />, keywords: 'descargar copia', run: async () => {
      const b = await exportarZip(esp); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'notas.zip'; a.click(); URL.revokeObjectURL(a.href);
    } },
  ];
  return (
    <CommandPalette open={open} onOpenChange={setComandos} items={cmds} placeholder="Escribe un comando…" onSelect={(i) => cmds.find((c) => c.id === i.id)?.run()} />
  );
}
