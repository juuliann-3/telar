import { lazy, Suspense, useEffect } from 'react';
import { TooltipProvider } from './ui/base';
import { ToastProvider } from './ui/overlays';
import { aplicarTema, useEstado } from './lib/estado';
import { useRuta } from './lib/router';
import { useAutoSync } from './sync/auto';
import PageScreen from './screens/PageScreen';
import Calendario from './screens/Calendario';
import Grafo from './screens/Grafo';
import { Ajustes, Diario, Espacios, Etiquetas, Inicio, Papelera, Plantillas, PublicadaPendiente } from './screens/Screens';

const DesignPage = lazy(() => import('./design/DesignPage'));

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

  let pantalla;
  switch (ruta.s) {
    case 'espacios': pantalla = <Espacios />; break;
    case 'inicio': pantalla = <Inicio esp={ruta.esp} />; break;
    case 'pagina': pantalla = <PageScreen esp={ruta.esp} id={ruta.id} />; break;
    case 'diario': pantalla = <Diario esp={ruta.esp} fecha={ruta.fecha} />; break;
    case 'plantillas': pantalla = <Plantillas esp={ruta.esp} />; break;
    case 'etiquetas': pantalla = <Etiquetas esp={ruta.esp} tag={ruta.tag} />; break;
    case 'papelera': pantalla = <Papelera esp={ruta.esp} />; break;
    case 'ajustes': pantalla = <Ajustes esp={ruta.esp} />; break;
    case 'grafo': pantalla = <Grafo esp={ruta.esp} />; break;
    case 'calendario': pantalla = <Calendario esp={ruta.esp} />; break;
    case 'publicada': pantalla = <PublicadaPendiente />; break;
    case 'design': pantalla = <Suspense fallback={null}><DesignPage /></Suspense>; break;
  }
  return (
    <TooltipProvider>
      <ToastProvider>{pantalla}</ToastProvider>
    </TooltipProvider>
  );
}
