// F3 Captura rápida: abre directo a escribir y guarda en la nota de hoy.
// Pantalla ligera a propósito: sin árbol, sin editor de bloques, para que se pueda escribir al instante.
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, X } from 'lucide-react';
import { db } from '../data/db';
import { abrirDiaria, capturar, espacioPorDefecto } from '../data/repo';
import { href, ir } from '../lib/router';
import { Button, Kbd } from '../ui/base';

const BORRADOR = 'borrador:captura';

function useEspacio(esp?: string) {
  const [id, setId] = useState<string | null | undefined>(esp);
  useEffect(() => { if (!esp) espacioPorDefecto().then(setId); else setId(esp); }, [esp]);
  return id;
}

export function Hoy() {
  const esp = useEspacio();
  useEffect(() => {
    if (esp) abrirDiaria(esp).then((p) => location.replace(href({ s: 'pagina', esp, id: p.id })));
    else if (esp === null) location.replace(href({ s: 'espacios' }));
  }, [esp]);
  return <div className="p-12 text-sm text-text-muted">Abriendo la nota de hoy…</div>;
}

export default function Capturar({ esp: espRuta }: { esp?: string }) {
  const esp = useEspacio(espRuta);
  const espacio = useLiveQuery(() => (esp ? db.espacios.get(esp) : undefined), [esp]);
  // borrador en localStorage: si se recarga o se cierra sin guardar, el texto sigue ahí
  const [texto, setTextoEstado] = useState(() => { try { return localStorage.getItem(BORRADOR) ?? ''; } catch { return ''; } });
  const setTexto = (t: string) => { setTextoEstado(t); try { if (t) localStorage.setItem(BORRADOR, t); else localStorage.removeItem(BORRADOR); } catch { /* sin espacio */ } };
  const guardando = useRef(false); // un doble clic no apunta dos veces
  const [guardado, setGuardado] = useState<{ hora: string; id: string } | null>(null);
  const [error, setError] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { document.title = 'Apuntar · Telar'; }, []);

  const guardar = async () => {
    if (!esp || !texto.trim() || guardando.current) return;
    guardando.current = true;
    try {
      const d = await capturar(esp, texto);
      if (!d) return;
      setGuardado({ hora: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }), id: d.id });
      setTexto(''); setError('');
      ref.current?.focus();
    } catch {
      setError('No se pudo guardar. El texto sigue aquí; inténtalo otra vez.');
    } finally { guardando.current = false; }
  };

  if (esp === null) {
    return (
      <main className="mx-auto max-w-xl p-6">
        <h1 className="text-h2 mb-2">Apuntar</h1>
        <p className="text-text-muted">Primero necesitas un espacio. <a className="text-accent underline" href={href({ s: 'espacios' })}>Crear uno</a></p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex h-dvh max-w-xl flex-col gap-3 p-4 sm:p-8">
      <header className="flex items-center justify-between">
        <h1 className="text-h3">Apuntar <span className="text-sm font-normal text-text-muted">· {espacio?.nombre ?? ''}</span></h1>
        <Button size="sm" variant="ghost" icon={<X className="size-4" />} onClick={() => esp && ir({ s: 'inicio', esp })}>Cerrar</Button>
      </header>
      <label htmlFor="captura" className="sr-only">Nota rápida</label>
      <textarea
        id="captura" ref={ref} autoFocus value={texto}
        onChange={(e) => { setTexto(e.target.value); if (guardado) setGuardado(null); }}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); guardar(); } }}
        placeholder="¿Qué quieres apuntar?"
        className="min-h-40 flex-1 resize-none rounded-md border border-border bg-bg p-3 text-base outline-none focus:border-accent"
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={guardar} disabled={!texto.trim() || !esp}>Guardar en la nota de hoy</Button>
        <span className="hidden text-xs text-text-muted sm:inline"><Kbd>Ctrl</Kbd> + <Kbd>Enter</Kbd></span>
        <p role="status" aria-live="polite" className="text-sm text-text-muted">
          {guardado && <><Check className="mr-1 inline size-4 text-success" aria-hidden />Guardado a las {guardado.hora}. <a className="text-accent underline" href={href({ s: 'pagina', esp: esp!, id: guardado.id })}>Ver la nota de hoy</a></>}
        </p>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </main>
  );
}
