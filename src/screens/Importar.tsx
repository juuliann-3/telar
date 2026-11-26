// S25 Importar: carpeta de Markdown (escritorio) o .zip (también en móvil).
import { useRef, useState } from 'react';
import { FileArchive, FolderOpen, Upload } from 'lucide-react';
import { importarBoveda, leerZip, type ArchivoImport, type InformeImport } from '../data/importar';
import { Button } from '../ui/base';
import { Dialog } from '../ui/overlays';
import { ir } from '../lib/router';

export function Importar() {
  const carpeta = useRef<HTMLInputElement>(null);
  const zip = useRef<HTMLInputElement>(null);
  const [trabajando, setTrabajando] = useState('');
  const [informe, setInforme] = useState<InformeImport | null>(null);
  const [error, setError] = useState('');

  const ejecutar = async (nombre: string, archivos: ArchivoImport[], otros: string[]) => {
    if (!archivos.some((a) => /\.(md|csv)$/i.test(a.ruta))) { setError('No hay ninguna nota (.md) en lo que has elegido.'); return; }
    setTrabajando(`Importando ${archivos.length} archivos…`);
    try { setInforme(await importarBoveda(nombre, archivos, otros)); }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo importar'); }
    finally { setTrabajando(''); }
  };

  const deCarpeta = async (fl: FileList | null) => {
    if (!fl?.length) return;
    setError('');
    const lista = [...fl];
    const nombre = (lista[0].webkitRelativePath || lista[0].name).split('/')[0];
    const archivos: ArchivoImport[] = []; const otros: string[] = [];
    setTrabajando('Leyendo la carpeta…');
    for (const f of lista) {
      const ruta = f.webkitRelativePath || f.name;
      if (/\.(md|csv|json)$/i.test(f.name) && f.size < 5_000_000) archivos.push({ ruta, texto: await f.text() });
      else otros.push(ruta);
    }
    await ejecutar(nombre, archivos, otros);
  };

  const deZip = async (fl: FileList | null) => {
    const f = fl?.[0];
    if (!f) return;
    setError(''); setTrabajando('Descomprimiendo…');
    try {
      const { archivos, otros } = await leerZip(new Uint8Array(await f.arrayBuffer()));
      await ejecutar(f.name.replace(/\.zip$/i, ''), archivos, otros);
    } catch { setTrabajando(''); setError('El archivo no es un .zip válido.'); }
  };

  return (
    <section className="border-t border-border py-6" aria-labelledby="imp-h">
      <h2 id="imp-h" className="mb-1 flex items-center gap-2 font-medium"><Upload className="size-4" /> Importar</h2>
      <p className="mb-4 text-sm text-text-muted">Trae cualquier carpeta de Markdown a un espacio nuevo. Las carpetas se convierten en páginas anidadas, el frontmatter en propiedades y los <code className="rounded-xs bg-surface px-1">[[enlaces]]</code> siguen funcionando. También sirve para el .zip que exporta esta app y para los exports en <strong>Markdown y CSV</strong> de otras apps de notas por bloques: cada tabla llega como una base con sus columnas, y los enlaces entre páginas se conservan.</p>
      <div className="flex flex-wrap gap-2">
        <Button icon={<FolderOpen className="size-4" />} onClick={() => carpeta.current?.click()} loading={!!trabajando}>Elegir carpeta</Button>
        <Button icon={<FileArchive className="size-4" />} onClick={() => zip.current?.click()} disabled={!!trabajando}>Elegir .zip</Button>
      </div>
      {/* webkitdirectory no está en los tipos de React */}
      <input ref={carpeta} type="file" className="hidden" aria-label="Carpeta para importar" multiple {...{ webkitdirectory: '', directory: '' }} onChange={(e) => { deCarpeta(e.target.files); e.target.value = ''; }} />
      <input ref={zip} type="file" className="hidden" aria-label="Archivo .zip para importar" accept=".zip,application/zip" onChange={(e) => { deZip(e.target.files); e.target.value = ''; }} />
      {trabajando && <p role="status" className="mt-3 text-sm text-text-muted">{trabajando}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      <p className="mt-2 text-xs text-text-muted">En el móvil no se pueden elegir carpetas: comprime la bóveda en un .zip. Las imágenes y otros adjuntos todavía no se importan (se listan al terminar).</p>
      <Dialog open={!!informe} onOpenChange={(o) => !o && setInforme(null)} title="Importación terminada"
        footer={<><Button variant="ghost" onClick={() => setInforme(null)}>Cerrar</Button><Button variant="primary" onClick={() => { const id = informe!.espacioId; setInforme(null); ir({ s: 'inicio', esp: id }); }}>Abrir el espacio</Button></>}>
        {informe && (
          <div className="flex flex-col gap-2 text-sm">
            <ul className="list-disc pl-5">
              <li><strong>{informe.paginas}</strong> notas importadas{informe.carpetas ? `, y ${informe.carpetas} carpeta(s) convertidas en página` : ''}.</li>
              {!!informe.bases && <li><strong>{informe.bases}</strong> base(s) de datos con <strong>{informe.registros}</strong> registro(s), desde sus CSV.</li>}
              {informe.plantillas > 0 && <li>{informe.plantillas} plantilla(s).</li>}
              {informe.diarias > 0 && <li>{informe.diarias} nota(s) diaria(s), visibles en el calendario.</li>}
              {informe.ocultos > 0 && <li className="text-text-muted">{informe.ocultos} archivo(s) de configuración ignorados (carpetas ocultas como .trash o .git).</li>}
            </ul>
            {informe.omitidos.length > 0 && (
              <details>
                <summary className="cursor-pointer text-warning">{informe.omitidos.length} archivo(s) que no son notas no se han importado</summary>
                <ul className="mt-1 max-h-40 overflow-auto font-mono text-xs text-text-muted">{informe.omitidos.slice(0, 200).map((o) => <li key={o}>{o}</li>)}</ul>
              </details>
            )}
          </div>
        )}
      </Dialog>
    </section>
  );
}
