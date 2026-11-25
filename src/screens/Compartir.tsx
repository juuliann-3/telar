// S20 Diálogo compartir / publicar.
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Copy, ExternalLink } from 'lucide-react';
import { db, type Pagina } from '../data/db';
import { Button, Checkbox, Input, Switch } from '../ui/base';
import { Dialog, useToast } from '../ui/overlays';
import { href } from '../lib/router';
import { despublicar, leerPublicaciones, publicar, slugDe, urlPublica, type Publicacion } from '../sync/publicar';

export function Compartir({ p, open, onOpenChange }: { p: Pagina; open: boolean; onOpenChange: (o: boolean) => void }) {
  const cfg = useLiveQuery(() => db.ajustes.get('github'), [])?.valor as { publico?: string } | undefined;
  const tieneToken = useLiveQuery(() => db.ajustes.get('github-token').then((t) => !!t?.valor), []);
  const pubs = useLiveQuery(() => leerPublicaciones(), [open]) ?? [];
  const mia: Publicacion | undefined = pubs.find((x) => x.paginaId === p.id);
  const porMadre = mia?.por ? pubs.find((x) => x.paginaId === mia.por) : undefined;
  const [subs, setSubs] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();
  useEffect(() => { setSubs(!!mia?.subpaginas); setError(''); }, [open, mia?.subpaginas]);

  const listo = !!cfg?.publico && !!tieneToken;
  const url = cfg?.publico ? urlPublica(cfg.publico, mia?.slug ?? slugDe(p)) : '';

  const hacer = async (fn: () => Promise<unknown>, ok: string) => {
    setTrabajando(true); setError('');
    try { await fn(); toast({ kind: 'success', text: ok }); } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo completar'); } finally { setTrabajando(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Publicar en la web" description="Crea una copia de solo lectura con su propio enlace, en tu GitHub Pages."
      footer={<Button variant="ghost" onClick={() => onOpenChange(false)}>Cerrar</Button>}>
      {!listo ? (
        <p className="text-sm">Para publicar necesitas conectar GitHub y elegir un repositorio <strong>público</strong> en <a className="text-accent underline" href={href({ s: 'ajustes', esp: p.espacioId })} onClick={() => onOpenChange(false)}>Ajustes</a>.</p>
      ) : (
        <div className="flex flex-col gap-4">
          {porMadre && <p className="text-sm text-text-muted">Publicada como subpágina de «{porMadre.titulo}».</p>}
          <Switch label={mia ? 'Publicada' : 'Publicar esta página'} checked={!!mia} disabled={trabajando || !!porMadre}
            onCheckedChange={(v) => hacer(() => (v ? publicar(p.id, subs) : despublicar(p.id)), v ? 'Página publicada' : 'Página retirada')} />
          {!porMadre && <Checkbox label="Incluir subpáginas" checked={subs} disabled={trabajando} onCheckedChange={(v) => { setSubs(!!v); if (mia) hacer(() => publicar(p.id, !!v), 'Publicación actualizada'); }} />}
          {mia && (
            <>
              <div className="flex items-end gap-2">
                <div className="flex-1"><Input label="Enlace público" readOnly value={url} onFocus={(e) => e.target.select()} /></div>
                <Button icon={<Copy className="size-4" />} onClick={() => { navigator.clipboard?.writeText(url); toast({ kind: 'success', text: 'Enlace copiado' }); }}>Copiar</Button>
                <a href={url} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center rounded-md border border-border px-2 hover:bg-surface-hover" aria-label="Abrir en otra pestaña"><ExternalLink className="size-4" /></a>
              </div>
              <Button variant="secondary" loading={trabajando} onClick={() => hacer(() => publicar(p.id, subs), 'Publicación actualizada')}>Actualizar con los últimos cambios</Button>
            </>
          )}
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <ul className="list-disc space-y-1 pl-5 text-xs text-text-muted">
            <li>Los enlaces a páginas no publicadas se muestran como texto normal.</li>
            <li>GitHub Pages puede tardar un minuto en mostrar los cambios.</li>
            <li className="text-warning">El repositorio público guarda historial: retirar una página no borra sus versiones antiguas.</li>
          </ul>
        </div>
      )}
    </Dialog>
  );
}
