// Portada de página: un degradado (hecho con los colores de etiqueta, en claro y en oscuro) o una imagen por enlace https.
import { useState } from 'react';
import { ImageIcon, Trash2 } from 'lucide-react';
import type { Pagina } from '../data/db';
import { actualizarPagina } from '../data/repo';
import { Button, Input } from '../ui/base';
import { Popover } from '../ui/overlays';
import { cn } from '../ui/cn';

export const DEGRADADOS = ['degradado-1', 'degradado-2', 'degradado-3', 'degradado-4', 'degradado-5', 'degradado-6'] as const;
const NOMBRES: Record<string, string> = { 'degradado-1': 'Azul y morado', 'degradado-2': 'Verde y azul', 'degradado-3': 'Naranja y rosa', 'degradado-4': 'Amarillo y verde', 'degradado-5': 'Rosa y morado', 'degradado-6': 'Gris y marrón' };
export const esUrlImagen = (v?: string) => !!v && /^https:\/\/\S+$/.test(v);

function Selector({ p, cerrar }: { p: Pagina; cerrar?: () => void }) {
  const [url, setUrl] = useState(esUrlImagen(p.portada) ? p.portada! : '');
  const [error, setError] = useState('');
  const poner = (v?: string) => { actualizarPagina(p.id, { portada: v }); cerrar?.(); };
  return (
    <div className="flex w-72 flex-col gap-3">
      <div role="radiogroup" aria-label="Degradados" className="grid grid-cols-3 gap-2">
        {DEGRADADOS.map((d) => (
          <button key={d} role="radio" aria-checked={p.portada === d} aria-label={NOMBRES[d]} title={NOMBRES[d]} onClick={() => poner(d)}
            className={cn('portada h-12 rounded-sm', d, p.portada === d && 'ring-2 ring-accent ring-offset-2 ring-offset-bg')} />
        ))}
      </div>
      <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (!esUrlImagen(url.trim())) { setError('Pega un enlace que empiece por https://'); return; } poner(url.trim()); }}>
        <Input label="Imagen desde un enlace" placeholder="https://…/foto.jpg" value={url} onChange={(e) => { setUrl(e.target.value); setError(''); }} error={error || undefined} />
        <Button type="submit" size="sm">Usar esta imagen</Button>
      </form>
      {p.portada && <Button size="sm" variant="ghost" className="text-danger" icon={<Trash2 className="size-3.5" />} onClick={() => poner(undefined)}>Quitar portada</Button>}
    </div>
  );
}

/** Botón «Añadir portada» (cuando no hay). */
export function AnadirPortada({ p }: { p: Pagina }) {
  return (
    <Popover trigger={<Button size="sm" variant="ghost" icon={<ImageIcon className="size-4" />} className="opacity-0 group-hover/head:opacity-100 focus:opacity-100">Añadir portada</Button>}>
      <Selector p={p} />
    </Popover>
  );
}

/** La franja de portada, encima del título. */
export function Portada({ p }: { p: Pagina }) {
  const [rota, setRota] = useState(false);
  if (!p.portada) return null;
  const img = esUrlImagen(p.portada);
  return (
    <div className={cn('group/portada portada relative h-36 w-full overflow-hidden md:h-52', !img && p.portada, (img && rota) && 'degradado-6')}>
      {img && !rota && <img src={p.portada} alt="" className="size-full object-cover" referrerPolicy="no-referrer" onError={() => setRota(true)} />}
      {img && rota && <p className="absolute inset-0 flex items-center justify-center text-sm text-text-muted">No se pudo cargar la imagen de portada</p>}
      {!p.enPapeleraEn && (
        <div className="absolute bottom-2 right-3 opacity-0 transition-opacity focus-within:opacity-100 group-hover/portada:opacity-100 max-md:opacity-100">
          <Popover trigger={<Button size="sm" className="bg-bg/90">Cambiar portada</Button>}><Selector p={p} /></Popover>
        </div>
      )}
    </div>
  );
}
