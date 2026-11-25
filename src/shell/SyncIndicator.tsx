import { AlertTriangle, Cloud, CloudOff, Loader2, RefreshCw, Check } from 'lucide-react';
import { IconButton, Tooltip } from '../ui/base';
import { sincronizarAhora, useSync } from '../sync/auto';
import { ir } from '../lib/router';

const hace = (t: number | null) => {
  if (!t) return 'nunca';
  const s = Math.round((Date.now() - t) / 1000);
  return s < 60 ? 'hace un momento' : s < 3600 ? `hace ${Math.round(s / 60)} min` : new Date(t).toLocaleString('es-ES', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });
};

export function SyncIndicator({ esp }: { esp: string }) {
  const { estado, ultima, error } = useSync();
  const info: Record<typeof estado, { icon: React.ReactNode; texto: string }> = {
    'sin-configurar': { icon: <CloudOff />, texto: 'Sin sincronizar: conecta GitHub en Ajustes' },
    'al-dia': { icon: <span className="relative"><Cloud /><Check className="absolute -bottom-0.5 -right-1 !size-2.5 text-success" strokeWidth={4} /></span>, texto: `Sincronizado ${hace(ultima)}` },
    pendiente: { icon: <RefreshCw />, texto: 'Cambios pendientes de subir' },
    sincronizando: { icon: <Loader2 className="animate-spin" />, texto: 'Sincronizando…' },
    error: { icon: <AlertTriangle className="text-danger" />, texto: `Error: ${error ?? ''}` },
    'sin-conexion': { icon: <CloudOff className="text-warning" />, texto: 'Sin conexión: los cambios se guardan aquí y se subirán después' },
  };
  const i = info[estado];
  return (
    <Tooltip content={i.texto}>
      <IconButton label={i.texto} onClick={() => (estado === 'sin-configurar' || estado === 'error' ? ir({ s: 'ajustes', esp }) : sincronizarAhora())}>{i.icon}</IconButton>
    </Tooltip>
  );
}
