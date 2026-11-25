import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import * as DropdownP from '@radix-ui/react-dropdown-menu';
import * as ContextP from '@radix-ui/react-context-menu';
import * as PopoverP from '@radix-ui/react-popover';
import * as DialogP from '@radix-ui/react-dialog';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { cn } from './cn';
import { IconButton } from './base';

const popCls = 'anim-pop z-50 min-w-[200px] rounded-lg border border-border bg-bg p-1 text-sm shadow-pop';
const itemCls = cn(
  'flex h-7 cursor-default select-none items-center gap-2 rounded-sm px-2 text-text outline-none',
  'data-[highlighted]:bg-surface-hover data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:text-text-muted',
);

/* ---------- Menu (desplegable) y ContextMenu (clic derecho) comparten ítems ---------- */
export interface MenuItem {
  label?: string;
  icon?: ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
  onSelect?: () => void;
}

function Items({ items, kind }: { items: MenuItem[]; kind: 'dropdown' | 'context' }) {
  const P = kind === 'dropdown' ? DropdownP : ContextP;
  return (
    <>
      {items.map((it, i) =>
        it.separator ? (
          <P.Separator key={i} className="my-1 h-px bg-border" />
        ) : (
          <P.Item key={i} disabled={it.disabled} onSelect={it.onSelect} className={cn(itemCls, it.danger && 'text-danger [&_svg]:text-danger')}>
            {it.icon}
            <span className="flex-1">{it.label}</span>
            {it.shortcut && <span className="text-xs text-text-muted">{it.shortcut}</span>}
          </P.Item>
        ),
      )}
    </>
  );
}

export function Menu({ trigger, items, align = 'start' }: { trigger: ReactNode; items: MenuItem[]; align?: 'start' | 'end' }) {
  return (
    <DropdownP.Root>
      <DropdownP.Trigger asChild>{trigger}</DropdownP.Trigger>
      <DropdownP.Portal>
        <DropdownP.Content align={align} sideOffset={4} className={popCls}>
          <Items items={items} kind="dropdown" />
        </DropdownP.Content>
      </DropdownP.Portal>
    </DropdownP.Root>
  );
}

export function ContextMenu({ children, items }: { children: ReactNode; items: MenuItem[] }) {
  return (
    <ContextP.Root>
      <ContextP.Trigger asChild>{children}</ContextP.Trigger>
      <ContextP.Portal>
        <ContextP.Content className={popCls}>
          <Items items={items} kind="context" />
        </ContextP.Content>
      </ContextP.Portal>
    </ContextP.Root>
  );
}

/* ---------- Popover ---------- */
export function Popover({ trigger, children, align = 'start', className }: { trigger: ReactNode; children: ReactNode; align?: 'start' | 'center' | 'end'; className?: string }) {
  return (
    <PopoverP.Root>
      <PopoverP.Trigger asChild>{trigger}</PopoverP.Trigger>
      <PopoverP.Portal>
        <PopoverP.Content align={align} sideOffset={4} className={cn(popCls, 'p-2', className)}>
          {children}
        </PopoverP.Content>
      </PopoverP.Portal>
    </PopoverP.Root>
  );
}

/* ---------- Dialog (centrado) y SidePanel (lateral derecho: abrir registro como página) ---------- */
interface DialogProps {
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
  trigger?: ReactNode;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  side?: boolean;
  hideTitle?: boolean;
}
export function Dialog({ open, onOpenChange, trigger, title, description, children, footer, side, hideTitle }: DialogProps) {
  return (
    <DialogP.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogP.Trigger asChild>{trigger}</DialogP.Trigger>}
      <DialogP.Portal>
        <DialogP.Overlay className="anim-fade fixed inset-0 z-40 bg-overlay/40" />
        <DialogP.Content
          className={cn(
            'fixed z-50 flex flex-col bg-bg shadow-modal outline-none',
            side
              ? 'anim-slide inset-y-0 right-0 w-full max-w-[min(900px,92vw)] border-l border-border'
              : 'anim-pop left-1/2 top-[12vh] max-h-[76vh] w-[min(560px,calc(100vw-32px))] -translate-x-1/2 rounded-lg border border-border',
          )}
        >
          <div className={cn('flex items-start gap-3 px-5 pt-4', hideTitle && 'sr-only')}>
            <div className="flex-1">
              <DialogP.Title className="text-h3">{title}</DialogP.Title>
              {description && <DialogP.Description className="mt-1 text-sm text-text-muted">{description}</DialogP.Description>}
            </div>
            <DialogP.Close asChild>
              <IconButton label="Cerrar">
                <X />
              </IconButton>
            </DialogP.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-auto px-5 py-4">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-border px-5 py-3">{footer}</div>}
        </DialogP.Content>
      </DialogP.Portal>
    </DialogP.Root>
  );
}

/* ---------- Toast ---------- */
type ToastKind = 'info' | 'success' | 'error';
interface ToastItem { id: number; kind: ToastKind; text: string; action?: { label: string; run: () => void } }
const ToastCtx = createContext<(t: Omit<ToastItem, 'id'>) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { ...t, id }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), t.action ? 6000 : 4000);
  }, []);
  const icon = { info: <Info />, success: <CheckCircle2 className="text-success" />, error: <AlertTriangle className="text-danger" /> };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div role="region" aria-live="polite" aria-label="Notificaciones" className="fixed bottom-4 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2">
        {items.map((t) => (
          <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'} className="anim-pop flex items-center gap-2 rounded-md border border-border bg-bg px-3 py-2 text-sm shadow-pop [&>svg]:size-4">
            {icon[t.kind]}
            <span>{t.text}</span>
            {t.action && (
              <button className="ml-2 font-medium text-accent hover:underline" onClick={() => { t.action!.run(); setItems((s) => s.filter((x) => x.id !== t.id)); }}>
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
