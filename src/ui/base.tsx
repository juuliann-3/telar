import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';
import * as SwitchP from '@radix-ui/react-switch';
import * as CheckboxP from '@radix-ui/react-checkbox';
import * as TooltipP from '@radix-ui/react-tooltip';
import { Check, X } from 'lucide-react';
import { cn } from './cn';

/* ---------- Spinner ---------- */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('inline-block size-4 rounded-pill border-2 border-current border-r-transparent', className)}
      style={{ animation: 'spin .7s linear infinite' }}
    />
  );
}

/* ---------- Button ---------- */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';
const variants: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent hover:bg-accent-hover',
  secondary: 'bg-bg text-text border border-border hover:bg-surface-hover',
  ghost: 'text-text-muted hover:bg-surface-hover hover:text-text',
  danger: 'bg-danger text-on-accent hover:brightness-95',
};
const sizes: Record<Size, string> = {
  sm: 'h-7 px-2 text-sm gap-1.5',
  md: 'h-8 px-3 text-sm gap-2',
  lg: 'h-10 px-4 text-base gap-2',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex select-none items-center justify-center whitespace-nowrap rounded-md font-medium',
        'transition-colors duration-(--motion-fast) disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  );
});

/* ---------- IconButton (label obligatorio para lectores de pantalla) ---------- */
export const IconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { label: string; size?: 'sm' | 'md'; active?: boolean }>(
  function IconButton({ label, size = 'md', active, className, children, ...rest }, ref) {
    return (
      <button
        ref={ref}
        aria-label={label}
        aria-pressed={active}
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-sm text-text-muted transition-colors',
          'hover:bg-surface-hover hover:text-text disabled:opacity-50',
          active && 'bg-surface-active text-text',
          size === 'sm' ? 'size-6 [&_svg]:size-3.5' : 'size-7 [&_svg]:size-4',
          className,
        )}
        {...rest}
      >
        {children}
      </button>
    );
  },
);

/* ---------- Input ---------- */
export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leading?: ReactNode;
}
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, leading, id, className, ...rest },
  ref,
) {
  const fid = id ?? (label ? `in-${label.replace(/\s+/g, '-').toLowerCase()}` : undefined);
  const msgId = fid ? `${fid}-msg` : undefined;
  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label htmlFor={fid} className="text-xs text-text-muted">
          {label}
        </label>
      )}
      <div
        className={cn(
          'flex h-8 items-center gap-2 rounded-md border bg-bg px-2.5 text-sm',
          'focus-within:outline-2 focus-within:outline-accent focus-within:outline-offset-0',
          error ? 'border-danger' : 'border-border-input',
          className,
        )}
      >
        {leading && <span className="text-text-muted [&_svg]:size-4">{leading}</span>}
        <input
          ref={ref}
          id={fid}
          aria-invalid={!!error || undefined}
          aria-describedby={hint || error ? msgId : undefined}
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-text-muted focus-visible:outline-none"
          {...rest}
        />
      </div>
      {(error || hint) && (
        <p id={msgId} className={cn('text-xs', error ? 'text-danger' : 'text-text-muted')}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
});

/* ---------- Kbd ---------- */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-xs border border-border bg-surface px-1 font-sans text-xs text-text-muted">
      {children}
    </kbd>
  );
}

/* ---------- Switch ---------- */
export function Switch({ label, ...rest }: SwitchP.SwitchProps & { label: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
      <SwitchP.Root
        className={cn(
          'relative h-5 w-9 shrink-0 rounded-pill border border-border-input bg-surface-active transition-colors',
          'data-[state=checked]:border-accent data-[state=checked]:bg-accent disabled:opacity-50',
        )}
        {...rest}
      >
        <SwitchP.Thumb className="block size-4 translate-x-0.5 rounded-pill bg-bg shadow-card transition-transform data-[state=checked]:translate-x-4" />
      </SwitchP.Root>
      {label}
    </label>
  );
}

/* ---------- Checkbox (también el "to-do" del editor) ---------- */
export function Checkbox({ label, className, ...rest }: CheckboxP.CheckboxProps & { label?: string }) {
  const box = (
    <CheckboxP.Root
      aria-label={label ? undefined : 'Marcar'}
      className={cn(
        'flex size-4 shrink-0 items-center justify-center rounded-xs border border-border-input bg-bg',
        'data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=checked]:text-on-accent',
        className,
      )}
      {...rest}
    >
      <CheckboxP.Indicator>
        <Check className="size-3" strokeWidth={3} />
      </CheckboxP.Indicator>
    </CheckboxP.Root>
  );
  if (!label) return box;
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
      {box}
      {label}
    </label>
  );
}

/* ---------- Tooltip ---------- */
export function Tooltip({ content, children, side = 'bottom' }: { content: ReactNode; children: ReactNode; side?: 'top' | 'bottom' | 'left' | 'right' }) {
  return (
    <TooltipP.Root delayDuration={400}>
      <TooltipP.Trigger asChild>{children}</TooltipP.Trigger>
      <TooltipP.Portal>
        <TooltipP.Content
          side={side}
          sideOffset={6}
          className="anim-pop z-50 flex items-center gap-1.5 rounded-sm bg-text px-2 py-1 text-xs text-bg shadow-pop"
        >
          {content}
        </TooltipP.Content>
      </TooltipP.Portal>
    </TooltipP.Root>
  );
}
export const TooltipProvider = TooltipP.Provider;

/* ---------- Pill (opciones de selección y etiquetas) ---------- */
export const PILL_COLORS = ['gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red'] as const;
export type PillColor = (typeof PILL_COLORS)[number];
const pillCls: Record<PillColor, string> = {
  gray: 'bg-tag-gray-bg text-tag-gray-text',
  brown: 'bg-tag-brown-bg text-tag-brown-text',
  orange: 'bg-tag-orange-bg text-tag-orange-text',
  yellow: 'bg-tag-yellow-bg text-tag-yellow-text',
  green: 'bg-tag-green-bg text-tag-green-text',
  blue: 'bg-tag-blue-bg text-tag-blue-text',
  purple: 'bg-tag-purple-bg text-tag-purple-text',
  pink: 'bg-tag-pink-bg text-tag-pink-text',
  red: 'bg-tag-red-bg text-tag-red-text',
};
export const NOMBRE_COLOR: Record<PillColor, string> = { gray: 'gris', brown: 'marrón', orange: 'naranja', yellow: 'amarillo', green: 'verde', blue: 'azul', purple: 'morado', pink: 'rosa', red: 'rojo' };
/** F7: fondo suave + barra a la izquierda para colorear filas y tarjetas según una opción. */
export const filaCls: Record<PillColor, string> = {
  gray: 'bg-tag-gray-bg/50 shadow-[inset_4px_0_0_var(--color-tag-gray-text)]',
  brown: 'bg-tag-brown-bg/50 shadow-[inset_4px_0_0_var(--color-tag-brown-text)]',
  orange: 'bg-tag-orange-bg/50 shadow-[inset_4px_0_0_var(--color-tag-orange-text)]',
  yellow: 'bg-tag-yellow-bg/50 shadow-[inset_4px_0_0_var(--color-tag-yellow-text)]',
  green: 'bg-tag-green-bg/50 shadow-[inset_4px_0_0_var(--color-tag-green-text)]',
  blue: 'bg-tag-blue-bg/50 shadow-[inset_4px_0_0_var(--color-tag-blue-text)]',
  purple: 'bg-tag-purple-bg/50 shadow-[inset_4px_0_0_var(--color-tag-purple-text)]',
  pink: 'bg-tag-pink-bg/50 shadow-[inset_4px_0_0_var(--color-tag-pink-text)]',
  red: 'bg-tag-red-bg/50 shadow-[inset_4px_0_0_var(--color-tag-red-text)]',
};
export const muestraCls: Record<PillColor, string> = Object.fromEntries(Object.entries(pillCls).map(([k, v]) => [k, v.split(' ')[0]])) as Record<PillColor, string>;
/** Texto plano de unos hijos de React (para etiquetas accesibles). */
const textoDe = (n: ReactNode): string => (typeof n === 'string' || typeof n === 'number' ? String(n) : Array.isArray(n) ? n.map(textoDe).join('') : '');

export function Pill({ color = 'gray', children, onRemove, shape = 'rounded' }: { color?: PillColor; children: ReactNode; onRemove?: () => void; shape?: 'rounded' | 'pill' }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 max-w-full items-center gap-1 px-1.5 text-xs font-medium',
        shape === 'pill' ? 'rounded-pill' : 'rounded-xs',
        pillCls[color],
      )}
    >
      <span className="truncate">{children}</span>
      {onRemove && (
        <button aria-label={`Quitar ${textoDe(children).replace(/\s+/g, ' ').trim()}`} onClick={onRemove} className="-mr-0.5 rounded-xs opacity-70 hover:opacity-100">
          <X className="size-3" />
        </button>
      )}
    </span>
  );
}
