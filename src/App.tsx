import { TooltipProvider } from './ui/base';
import { ToastProvider } from './ui/overlays';
import DesignPage from './design/DesignPage';

// De momento la app solo tiene la página del sistema de diseño (#/design).
// /replica-build añadirá el enrutado y las pantallas S01-S25.
export default function App() {
  return (
    <TooltipProvider>
      <ToastProvider>
        <DesignPage />
      </ToastProvider>
    </TooltipProvider>
  );
}
