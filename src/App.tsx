import { lazy, Suspense, useEffect } from 'react';
import { TooltipProvider } from './ui/base';
import { ToastProvider } from './ui/overlays';
import { aplicarTema, useEstado } from './lib/estado';
import { useRuta } from './lib/router';
import { useAutoSync } from './sync/auto';
import { enReposo } from './lib/reposo';
import Capturar, { Hoy } from './screens/Capturar';
import { Ajustes, Diario, Espacios, Etiquetas, Inicio, Papelera, Plantillas, PublicadaPendiente } from './screens/Screens';

const DesignPage = lazy(() => import('./design/DesignPage'));
// F2: lo pesado (el editor de bloques, el grafo, el calendario) se carga aparte; la captura rápida y el inicio no lo esperan
const cargarPagina = () => import('./screens/PageScreen');
const PageScreen = lazy(cargarPagina);
const Calendario = lazy(() => import('./screens/Calendario'));
const Grafo = lazy(() => import('./screens/Grafo'));
const Cargando = () => <div className="flex h-dvh items-center justify-center text-sm text-text-muted" role="status">Cargando…</div>;

export default function App() {
  const ruta = useRuta();
  const tema = useEstado((s) => s.tema);
  useAutoSync();
  useEffect(() => {
    aplicarTema(tema);
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const f = () => aplicarTema(useEstado.getState().tema);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [tema]);
  // que el navegador no borre los datos locales por falta de espacio
  useEffect(() => { navigator.storage?.persist?.(); }, []);
  // con la primera pantalla ya pintada, se trae el editor en segundo plano para que abrir una página sea inmediato
  useEffect(() => { enReposo(() => { cargarPagina(); }, 4000); }, []);

  let pantalla;
  switch (ruta.s) {
    case 'espacios': pantalla = <Espacios />; break;
    case 'inicio': pantalla = <Inicio esp={ruta.esp} />; break;
    case 'pagina': pantalla = <PageScreen esp={ruta.esp} id={ruta.id} ancla={ruta.ancla} />; break;
    case 'diario': pantalla = <Diario esp={ruta.esp} fecha={ruta.fecha} />; break;
    case 'plantillas': pantalla = <Plantillas esp={ruta.esp} />; break;
    case 'etiquetas': pantalla = <Etiquetas esp={ruta.esp} tag={ruta.tag} />; break;
    case 'papelera': pantalla = <Papelera esp={ruta.esp} />; break;
    case 'ajustes': pantalla = <Ajustes esp={ruta.esp} />; break;
    case 'grafo': pantalla = <Grafo esp={ruta.esp} />; break;
    case 'calendario': pantalla = <Calendario esp={ruta.esp} />; break;
    case 'publicada': pantalla = <PublicadaPendiente />; break;
    case 'capturar': pantalla = <Capturar esp={ruta.esp} />; break;
    case 'hoy': pantalla = <Hoy />; break;
    case 'design': pantalla = <Suspense fallback={null}><DesignPage /></Suspense>; break;
  }
  return (
    <TooltipProvider>
      <ToastProvider><Suspense fallback={<Cargando />}>{pantalla}</Suspense></ToastProvider>
    </TooltipProvider>
  );
}
